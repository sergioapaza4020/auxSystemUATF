import { mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { parseArgs } from "node:util";
import { es, Faker } from "@faker-js/faker";
import ExcelJS from "exceljs";
import JSZip from "jszip";

const SEED = 2026;
const TOTAL_USERS = 10_000;
const CI_BASE = 900_000_000;
const RU_BASE = 99_000_000;
const EXCEL_SIZES = [100, 1_000, 5_000, 10_000];
const MAX_UINT32 = 0xffff_ffff;
const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const GROUPS = ["A", "B", "C", "D", "E"] as const;
const CSV_HEADERS = [
  "index",
  "name",
  "lastname",
  "ci",
  "ru",
  "email",
  "test_group",
] as const;
// Column order and labels match UsersService.processImportFile in the backend.
const EXCEL_COLUMNS = [
  { header: "Nombres", key: "name", width: 24 },
  { header: "Apellidos", key: "lastname", width: 28 },
  { header: "CI", key: "ci", width: 16, style: { numFmt: "@" } },
  { header: "RU", key: "ru", width: 16, style: { numFmt: "@" } },
  { header: "Email", key: "email", width: 38 },
] as const;
const ZIP_TIMESTAMP = new Date("2000-01-01T00:00:00Z");

type Group = (typeof GROUPS)[number];
type User = {
  index: number;
  name: string;
  lastname: string;
  ci: string;
  ru: string;
  email: string;
  test_group: Group;
};

function integerOption(
  value: string | undefined,
  option: string,
  fallback: number,
  min: number,
) {
  if (value === undefined) return fallback;

  const number = Number(value);
  if (!/^\d+$/.test(value) || number < min || number > MAX_UINT32) {
    throw new Error(
      `${option} debe ser un entero entre ${min} y ${MAX_UINT32}.`,
    );
  }
  return number;
}

export function parseOptions(args: string[]) {
  const { values } = parseArgs({
    args,
    options: { total: { type: "string" }, seed: { type: "string" } },
  });
  return {
    total: integerOption(values.total, "--total", TOTAL_USERS, 1),
    seed: integerOption(values.seed, "--seed", SEED, 0),
  };
}

function singleName(value: string) {
  return /^\p{L}+(?:[-'’]\p{L}+)*$/u.test(value);
}

function distinctName(draw: () => string, previous?: string) {
  let value: string;
  do {
    value = draw();
  } while (
    !singleName(value) ||
    value.toLowerCase() === previous?.toLowerCase()
  );
  return value;
}

export function generateUsers(total: number, seed: number): User[] {
  const faker = new Faker({ locale: [es] });
  faker.seed(seed);
  // The Spanish lastName() pattern returns two surnames. Draw from its individual entries.
  const surnames =
    faker.definitions.person.last_name.generic?.filter(singleName);
  if (
    !surnames ||
    new Set(surnames.map((surname) => surname.toLowerCase())).size < 2
  ) {
    throw new Error(
      "La configuración española de Faker necesita al menos dos apellidos distintos.",
    );
  }
  const drawLastName = () => faker.helpers.arrayElement(surnames);

  const groupSize = Math.floor(total / GROUPS.length);
  const remainder = total % GROUPS.length;
  const users: User[] = [];
  for (const [groupIndex, group] of GROUPS.entries()) {
    const count = groupSize + Number(groupIndex < remainder);
    for (let offset = 0; offset < count; offset++) {
      const index = users.length + 1;
      const sex = faker.person.sexType();
      const drawFirstName = () => faker.person.firstName(sex);
      const firstName = distinctName(drawFirstName);
      const name =
        faker.number.int({ min: 1, max: 100 }) <= 35
          ? `${firstName} ${distinctName(drawFirstName, firstName)}`
          : firstName;
      const firstLastName = distinctName(drawLastName);
      users.push({
        index,
        name,
        lastname: `${firstLastName} ${distinctName(drawLastName, firstLastName)}`,
        ci: String(CI_BASE + index),
        ru: String(RU_BASE + index),
        email: `student${String(index).padStart(6, "0")}@example.test`,
        test_group: group,
      });
    }
  }
  return users;
}

function validateDataset(users: User[], total: number) {
  if (users.length !== total) {
    throw new Error(
      `Se esperaban ${total} usuarios y se generaron ${users.length}.`,
    );
  }

  const uniqueCounts = { ci: 0, ru: 0, email: 0 };
  for (const field of ["ci", "ru", "email"] as const) {
    uniqueCounts[field] = new Set(users.map((user) => user[field])).size;
    if (uniqueCounts[field] !== total)
      throw new Error(`Se encontraron valores duplicados en ${field}.`);
  }

  const groupCounts = { A: 0, B: 0, C: 0, D: 0, E: 0 };
  for (const user of users) {
    for (const { key } of EXCEL_COLUMNS) {
      if (typeof user[key] !== "string" || !user[key].trim()) {
        throw new Error(
          `Campo obligatorio vacío o inválido para el usuario ${user.index} (${key}).`,
        );
      }
    }
    if (
      !/^\d+$/.test(user.ci) ||
      !/^\d+$/.test(user.ru) ||
      !/^student\d{6,}@example\.test$/.test(user.email)
    ) {
      throw new Error(
        `El CI, RU o correo del usuario ${user.index} tiene un formato inválido.`,
      );
    }
    if (!GROUPS.includes(user.test_group))
      throw new Error(`Grupo inválido para el usuario ${user.index}.`);
    groupCounts[user.test_group]++;
  }

  if (
    new Set(EXCEL_SIZES).size !== EXCEL_SIZES.length ||
    EXCEL_SIZES.some(
      (size) => !Number.isInteger(size) || size < 1 || size >= 1_048_576,
    )
  ) {
    throw new Error(
      "Los tamaños de Excel deben ser únicos y permitir una fila de encabezados.",
    );
  }
  return {
    uniqueCounts,
    groupCounts,
    excelSizes: EXCEL_SIZES.filter((size) => size <= total),
  };
}

function csvField(value: string | number) {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function masterCsv(users: User[]) {
  const rows = users.map((user) =>
    CSV_HEADERS.map((key) => csvField(user[key])).join(","),
  );
  return `\uFEFF${CSV_HEADERS.join(",")}\r\n${rows.join("\r\n")}\r\n`;
}

async function excelFile(users: User[], size: number) {
  const workbook = new ExcelJS.Workbook();
  workbook.created = ZIP_TIMESTAMP;
  workbook.modified = ZIP_TIMESTAMP;
  const sheet = workbook.addWorksheet("Usuarios", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  sheet.columns = EXCEL_COLUMNS.map((column) => ({ ...column }));
  sheet.getRow(1).font = { bold: true };
  for (const user of users.slice(0, size)) {
    sheet.addRow(EXCEL_COLUMNS.map(({ key }) => user[key]));
  }

  // ExcelJS stamps each ZIP entry with the current time. Normalize those dates too.
  const zip = await JSZip.loadAsync(await workbook.xlsx.writeBuffer());
  zip.forEach((_, entry) => {
    entry.date = ZIP_TIMESTAMP;
  });
  const bytes = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
  });
  if (bytes.length > MAX_IMPORT_BYTES) {
    throw new Error(
      `users-${size}.xlsx supera el límite de 5 MiB de la importación masiva.`,
    );
  }
  return bytes;
}

export async function writeDataset(
  total: number,
  seed: number,
  outputDir: string,
) {
  const users = generateUsers(total, seed);
  const { uniqueCounts, groupCounts, excelSizes } = validateDataset(
    users,
    total,
  );
  const names = ["master-users.csv"];
  await mkdir(outputDir, { recursive: true });
  const stagingDir = await mkdtemp(join(outputDir, ".generating-"));
  try {
    await writeFile(join(stagingDir, names[0]), masterCsv(users), "utf8");
    for (const size of excelSizes) {
      const name = `users-${size}.xlsx`;
      await writeFile(join(stagingDir, name), await excelFile(users, size));
      names.push(name);
    }
    for (const name of names)
      await rename(join(stagingDir, name), join(outputDir, name));
  } finally {
    await rm(stagingDir, { recursive: true, force: true });
  }
  return {
    uniqueCounts,
    groupCounts,
    files: names.map((name) => join(outputDir, name)),
  };
}

async function main() {
  const { total, seed } = parseOptions(process.argv.slice(2));
  console.log(`Generando dataset...\nSeed: ${seed}\n`);
  const { uniqueCounts, groupCounts, files } = await writeDataset(
    total,
    seed,
    join(__dirname, "output"),
  );

  console.log("Dataset generado correctamente.\n");
  console.log(`Usuarios:       ${total}`);
  console.log(`CI únicos:      ${uniqueCounts.ci}`);
  console.log(`RU únicos:      ${uniqueCounts.ru}`);
  console.log(`Emails únicos:  ${uniqueCounts.email}\n`);
  console.log("Grupos de prueba:");
  for (const group of GROUPS)
    console.log(`  Grupo ${group}: ${groupCounts[group]}`);
  console.log("\nArchivos generados:");
  for (const file of files)
    console.log(`  ${relative(process.cwd(), file).replaceAll("\\", "/")}`);
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error(
      `Error al generar el dataset: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exitCode = 1;
  });
}
