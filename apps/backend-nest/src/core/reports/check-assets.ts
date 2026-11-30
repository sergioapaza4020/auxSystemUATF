import { reportTemplates, type ReportDocumentType } from './document-contract';
import { DocumentTemplateService } from './document-template.service';

async function main() {
  const templates = new DocumentTemplateService();
  for (const type of Object.keys(reportTemplates) as ReportDocumentType[]) {
    const markers = await templates.inspect(type);
    console.log(`${reportTemplates[type]}: ${markers.length} marcadores verificados`);
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
