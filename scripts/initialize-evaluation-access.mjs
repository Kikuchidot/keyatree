import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceRoleKey) {
  console.error("Supabase connection is not configured; no changes were made.");
  process.exit(1);
}

const supabase = createClient(url, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

try {
  const { data: bucket, error: bucketError } = await supabase.storage.getBucket("staff");
  if (bucketError || !bucket || bucket.public) {
    throw new Error("The staff bucket is unavailable or public; no changes were made.");
  }

  const storage = supabase.storage.from("staff");
  const { data: objects, error: listError } = await storage.list("permissions", {
    search: "evaluation-access.json",
    limit: 100,
  });
  if (listError) throw new Error("Unable to inspect existing permissions; no changes were made.");
  if (objects?.some((object) => object.name === "evaluation-access.json")) {
    console.log("Evaluation permissions already exist and were not changed.");
  } else {
    const { error: uploadError } = await storage.upload(
      "permissions/evaluation-access.json",
      JSON.stringify([
        { employeeId: "s_oka", role: "primary" },
        { employeeId: "s_sugita", role: "primary" },
        { employeeId: "s_tani", role: "final" },
      ]),
      { contentType: "application/json", cacheControl: "0", upsert: false },
    );
    if (uploadError) throw new Error("Unable to initialize permissions; verify the bucket and retry.");
    console.log("Initialized evaluation permissions for the three designated employee IDs.");
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : "Evaluation permissions initialization failed.");
  process.exitCode = 1;
}
