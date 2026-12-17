import { checkSupabaseConnectivity } from '../server/services/supabase/connectivityDiagnostics';

/**
 * Read-only staging connectivity diagnostic.
 * Prints safe state only. Credentials are never included in the output.
 */
const report = await checkSupabaseConnectivity();
console.log(JSON.stringify(report, null, 2));

if (report.status !== 'connected') {
  process.exitCode = 1;
}
