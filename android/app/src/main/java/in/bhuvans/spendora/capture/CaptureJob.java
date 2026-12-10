package in.bhuvans.spendora.capture;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import org.json.JSONObject;
import java.io.File;

public final class CaptureJob extends JobService {
    private static final int JOB_ID = 73182;
    private volatile boolean stopped;
    static void cancel(Context c) { ((JobScheduler)c.getSystemService(Context.JOB_SCHEDULER_SERVICE)).cancel(JOB_ID); }
    static void schedule(Context c) {
        JobInfo job = new JobInfo.Builder(JOB_ID, new ComponentName(c, CaptureJob.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setMinimumLatency(1000)
            .setBackoffCriteria(30000, JobInfo.BACKOFF_POLICY_EXPONENTIAL).build();
        int result = ((JobScheduler)c.getSystemService(Context.JOB_SCHEDULER_SERVICE)).schedule(job);
        DiagnosticLog.record(c, result == JobScheduler.RESULT_SUCCESS ? "Upload scheduled; waiting for network." : "Android could not schedule the upload. Try retrying.");
    }
    @Override public boolean onStartJob(JobParameters params) {
        stopped = false;
        new Thread(() -> { boolean retry = runQueue(); if (!stopped) jobFinished(params, retry); }).start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters params) { stopped = true; return true; }
    private boolean runQueue() {
        try {
            SecureStore store = new SecureStore(this); JSONObject config = store.config();
            if (config == null) { DiagnosticLog.record(this, "Upload stopped: no capture key saved."); Notices.problem(this, "Connect your capture key to send pending messages."); return false; }
            String token = config.getString("token"), owner = SecureStore.fingerprint(token);
            for (File file : CaptureQueue.pending(this)) {
                if (stopped) return true;
                JSONObject record = CaptureQueue.read(this, file);
                if (!owner.equals(record.getString("owner"))) {
                    DiagnosticLog.record(this, "Pending message belongs to a different capture key; not sent.");
                    Notices.problem(this, "A pending message belongs to a different capture key. Reconnect that key or remove pending messages in the app.");
                    continue;
                }
                JSONObject event = record.getJSONObject("event"); String id = event.getString("client_event_id");
                DiagnosticLog.record(this, "Sending queued message to Spendora.");
                CaptureClient.Result result = CaptureClient.post("/v1/captures", token, event, id);
                if (result.status >= 200 && result.status < 300) {
                    String status;
                    try { status = new JSONObject(result.body).optString("status", ""); } catch (Exception ignored) { status = ""; }
                    if (!file.delete()) { DiagnosticLog.record(this, "Server accepted message, but local queue cleanup failed; retry is safe."); return true; }
                    if (status.equals("linked")) DiagnosticLog.record(this, "Sent: transaction added to Review inbox.");
                    else if (status.equals("needs_input")) DiagnosticLog.record(this, "Sent: message needs more details in Review inbox.");
                    else if (status.equals("ignored")) DiagnosticLog.record(this, "Sent: server ignored a non-transaction message.");
                    else DiagnosticLog.record(this, "Server accepted message. Check Review inbox.");
                    if (status.equals("linked") || status.equals("needs_input")) Notices.captured(this, id);
                } else if (result.status == 429 || result.status >= 500 || result.status == 408) {
                    DiagnosticLog.record(this, "Temporary server error (HTTP " + result.status + "); will retry.");
                    return true;
                } else {
                    if (result.status == 401 && token.startsWith("et_android_")) {
                        DiagnosticLog.record(this, "Device connection was rejected. Sign out, then sign in again.");
                        Notices.problem(this, "Device access was rejected. Open Spendora Capture to sign in again.");
                    } else {
                        DiagnosticLog.record(this, "Upload failed (HTTP " + result.status + "). Check the connection and retry.");
                        Notices.problem(this, "A message could not be sent (HTTP " + result.status + "). Open Spendora Capture to check the connection and retry.");
                    }
                    return false;
                }
            }
            return false;
        } catch (java.io.IOException e) { DiagnosticLog.record(this, "Network error or timeout; queued message will be retried."); return true; }
          catch (Exception e) { DiagnosticLog.record(this, "Could not process a queued message. Check the saved connection and retry."); Notices.problem(this, "Could not process a saved message. Open Spendora Capture to retry."); return false; }
    }
}
