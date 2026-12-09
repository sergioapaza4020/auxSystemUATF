import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import ExcelJS from "exceljs";
import {
  generateUsers,
  masterCsv,
  parseOptions,
  writeDataset,
} from "./generate-users";

test("interpreta las opciones y rechaza cantidades y semillas inválidas", () => {
  assert.deepEqual(parseOptions([]), { total: 10_000, seed: 2026 });
  assert.deepEqual(parseOptions(["--total", "102", "--seed", "0"]), {
    total: 102,
    seed: 0,
  });
  for (const args of [
    ["--total", "0"],
    ["--total", "1.5"],
    ["--seed=-1"],
    ["--seed", "4294967296"],
    ["--foo"],
    ["--seed"],
  ]) {
    assert.throws(() => parseOptions(args));
  }
});

test("genera usuarios reproducibles con nombres distintos e identificadores únicos", () => {
  const users = generateUsers(500, 2026);
  assert.equal(users.length, 500);
  assert.deepEqual(users, generateUsers(500, 2026));
  assert.notDeepEqual(users, generateUsers(500, 2027));

  for (const field of ["ci", "ru", "email"] as const) {
    assert.equal(new Set(users.map((user) => user[field])).size, users.length);
  }
  for (const [offset, user] of users.entries()) {
    const index = offset + 1;
    assert.equal(user.index, index);
    assert.equal(user.ci, String(900_000_000 + index));
    assert.equal(user.ru, String(99_000_000 + index));
    assert.equal(
      user.email,
      `student${String(index).padStart(6, "0")}@example.test`,
    );
    const names = user.name.toLowerCase().split(" ");
    const surnames = user.lastname.toLowerCase().split(" ");
    assert.ok(names.length === 1 || names.length === 2);
    assert.equal(surnames.length, 2);
    assert.ok([...names, ...surnames].every(Boolean));
    assert.equal(new Set(names).size, names.length);
    assert.equal(new Set(surnames).size, surnames.length);
  }
  const twoNames = users.filter((user) => user.name.includes(" ")).length;
  assert.ok(
    twoNames >= 150 && twoNames <= 200,
    `${twoNames} usuarios con dos nombres`,
  );
});

test("reparte grupos consecutivos y asigna los sobrantes a los primeros grupos", () => {
  assert.deepEqual(
    generateUsers(2, 2026).map((user) => user.test_group),
    ["A", "B"],
  );
  assert.deepEqual(
    generateUsers(7, 2026).map((user) => user.test_group),
    ["A", "A", "B", "B", "C", "D", "E"],
  );
  assert.equal(
    generateUsers(10, 2026)
      .map((user) => user.test_group)
      .join(""),
    "AABBCCDDEE",
  );
});

test("serializa CSV UTF-8 con BOM, cabeceras, CRLF y escape de comas, comillas y saltos", () => {
  const [user] = generateUsers(1, 2026);
  const csv = masterCsv([
    { ...user, name: 'María, "Ana"', lastname: "Pérez\nDíaz" },
  ]);
  assert.equal(
    csv,
    "\uFEFFindex,name,lastname,ci,ru,email,test_group\r\n" +
      '1,"María, ""Ana""","Pérez\nDíaz",900000001,99000001,student000001@example.test,A\r\n',
  );
});

test("exporta los tamaños disponibles y conserva el contrato de importación", async (t) => {
  const scratch = join(__dirname, "output");
  await mkdir(scratch, { recursive: true });
  const directory = await mkdtemp(join(scratch, ".test-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const output = join(directory, "output");
  const result = await writeDataset(102, 2026, output);
  assert.deepEqual(result.groupCounts, { A: 21, B: 21, C: 20, D: 20, E: 20 });
  assert.deepEqual(result.uniqueCounts, { ci: 102, ru: 102, email: 102 });
  assert.deepEqual((await readdir(output)).sort(), [
    "master-users.csv",
    "users-100.xlsx",
  ]);

  const csv = await readFile(result.files[0]);
  assert.deepEqual([...csv.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  const lines = csv.toString("utf8").trimEnd().split("\r\n");
  assert.equal(lines.length, 103);
  assert.equal(lines[0], "\uFEFFindex,name,lastname,ci,ru,email,test_group");

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(result.files[1]);
  assert.equal(workbook.worksheets.length, 1);
  const [sheet] = workbook.worksheets;
  assert.equal(sheet.name, "Usuarios");
  assert.equal(sheet.rowCount, 101);
  assert.equal(sheet.views.length, 1);
  assert.equal(sheet.views[0].state, "frozen");
  assert.equal("ySplit" in sheet.views[0] && sheet.views[0].ySplit, 1);
  assert.equal(sheet.columnCount, 5);
  const headers = ["Nombres", "Apellidos", "CI", "RU", "Email"];
  for (const [columnIndex, header] of headers.entries()) {
    const cell = sheet.getRow(1).getCell(columnIndex + 1);
    assert.equal(cell.value, header);
    assert.equal(cell.font.bold, true);
    assert.ok(Number(sheet.getColumn(columnIndex + 1).width) >= header.length);
  }
  for (let index = 1; index <= 100; index++) {
    const row = sheet.getRow(index + 1);
    const cells = headers.map(
      (_, columnIndex) => row.getCell(columnIndex + 1).value,
    );
    assert.deepEqual(cells, lines[index].split(",").slice(1, 6));
    assert.equal(row.getCell(3).numFmt, "@");
    assert.equal(row.getCell(4).numFmt, "@");
    assert.match(row.getCell(5).text, /^student\d{6}@example\.test$/);
  }

  const repeat = await writeDataset(102, 2026, join(directory, "repeat"));
  for (const [index, path] of repeat.files.entries()) {
    assert.deepEqual(await readFile(path), await readFile(result.files[index]));
  }
  const smallerOutput = join(directory, "smaller");
  await writeDataset(99, 2026, smallerOutput);
  assert.deepEqual(await readdir(smallerOutput), ["master-users.csv"]);
});
