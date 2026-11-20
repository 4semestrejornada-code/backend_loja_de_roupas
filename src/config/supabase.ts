import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | undefined;

export default function getSupabase() {
    if (client) return client;

    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SECRET_KEY;
    if (!url || !key) {
        throw new Error("Variáveis de ambiente do Supabase não configuradas.");
    }

    client = createClient(url, key, {
        auth: { autoRefreshToken: false, persistSession: false },
    });
    return client;
}
