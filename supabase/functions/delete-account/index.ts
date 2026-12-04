import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return jsonResponse({ error: "Unauthorized" }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return jsonResponse({ error: "Server configuration is incomplete" }, 500);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await userClient.auth.getUser();
  if (authError || !authData.user) return jsonResponse({ error: "Unauthorized" }, 401);

  const userId = authData.user.id;
  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const allFiles = [];
    for (let offset = 0; ; offset += 1000) {
      const { data: files, error: listError } = await admin.storage
        .from("task-images")
        .list(userId, { limit: 1000, offset });
      if (listError) throw new Error(`Could not list user files: ${listError.message}`);
      const page = (files || []).filter((file) => file.id && file.name);
      allFiles.push(...page);
      if (!files || files.length < 1000) break;
    }

    const filePaths = allFiles.map((file) => `${userId}/${file.name}`);
    if (filePaths.length) {
      const { error } = await admin.storage.from("task-images").remove(filePaths);
      if (error) throw new Error(`Could not remove user files: ${error.message}`);
    }

    const { error: tasksError } = await admin.from("tasks").delete().eq("user_id", userId);
    if (tasksError) throw new Error(`Could not remove user tasks: ${tasksError.message}`);

    const { error: deleteUserError } = await admin.auth.admin.deleteUser(userId);
    if (deleteUserError) throw new Error(`Could not delete auth user: ${deleteUserError.message}`);

    return jsonResponse({ success: true });
  } catch (error) {
    return jsonResponse({ error: error instanceof Error ? error.message : "Account deletion failed" }, 500);
  }
});
