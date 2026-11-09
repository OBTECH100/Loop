import { created, withAuth } from "@/lib/api";
import { badRequest } from "@/lib/errors";
import { CsvFileError, MAX_CSV_BYTES } from "@/lib/csv";
import { importFeedbackCsv } from "@/services/csv-import.service";

export const dynamic = "force-dynamic";

/** multipart/form-data with a single `file` field (.csv, up to 2 MB / 5000 rows). */
export const POST = withAuth("feedback:write", async (ctx, req) => {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw badRequest("Send the CSV as multipart form data in a field named “file”.");
  }
  const file = form.get("file");
  if (!(file instanceof File)) throw badRequest("Choose a CSV file to upload.");
  if (file.size === 0) throw badRequest("The file is empty.");
  if (file.size > MAX_CSV_BYTES) throw badRequest("The file is larger than 2 MB. Split it into smaller files.");
  try {
    return created(await importFeedbackCsv(ctx, await file.text()));
  } catch (err) {
    if (err instanceof CsvFileError) throw badRequest(err.message);
    throw err;
  }
});
