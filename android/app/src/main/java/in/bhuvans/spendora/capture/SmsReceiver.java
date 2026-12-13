package in.bhuvans.spendora.capture;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.provider.Telephony;
import android.telephony.SmsMessage;
import org.json.JSONObject;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.UUID;

public final class SmsReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        if (!Telephony.Sms.Intents.SMS_RECEIVED_ACTION.equals(intent.getAction())) return;
        DiagnosticLog.record(context, "New SMS received by app.");
        try {
          synchronized (SecureStore.SESSION_LOCK) {
            if (!context.getSharedPreferences("capture", 0).getBoolean("broad_capture_allowed", false)) {
                DiagnosticLog.record(context, "Capture is paused; enable it in Spendora Capture."); return;
            }
            SecureStore store = new SecureStore(context); JSONObject config = store.config();
            if (config == null) { DiagnosticLog.record(context, "Not captured: connect a capture key first."); return; }
            SmsMessage[] parts = Telephony.Sms.Intents.getMessagesFromIntent(intent);
            if (parts == null || parts.length == 0 || parts[0] == null) { DiagnosticLog.record(context, "Could not read SMS content."); return; }
            String sender = parts[0].getDisplayOriginatingAddress();
            if (sender == null || sender.trim().isEmpty()) sender = "Unknown";
            StringBuilder body = new StringBuilder();
            for (SmsMessage part : parts) {
                if (part == null) { DiagnosticLog.record(context, "Could not read all SMS parts."); return; }
                String partSender = part.getDisplayOriginatingAddress();
                if (partSender != null && !sender.equals(partSender)) { DiagnosticLog.record(context, "SMS parts have inconsistent senders."); return; }
                body.append(part.getMessageBody());
            }
            String message = body.toString();
            MessageFilter.Decision decision = MessageFilter.check(message);
            if (decision == MessageFilter.Decision.NO_AMOUNT) { DiagnosticLog.record(context, "Skipped: no supported currency amount."); return; }
            if (decision == MessageFilter.Decision.NO_TRANSACTION) { DiagnosticLog.record(context, "Skipped: no supported transaction wording."); return; }
            if (decision == MessageFilter.Decision.EXCLUDED) { DiagnosticLog.record(context, "Skipped: possible OTP or failed alert."); return; }
            if (sender.getBytes(StandardCharsets.UTF_8).length > 100 || message.getBytes(StandardCharsets.UTF_8).length > 8192) {
                DiagnosticLog.record(context, "Skipped: SMS sender or message exceeds the API limit."); return;
            }
            String id = UUID.randomUUID().toString();
            JSONObject event = new JSONObject().put("client_event_id", id).put("sender", sender)
                .put("message", message).put("message_received_at", Instant.now().toString());
            CaptureQueue.enqueue(context, event, SecureStore.fingerprint(config.getString("token")));
            DiagnosticLog.record(context, "Amount detected; message queued for sending.");
            CaptureJob.schedule(context);
          }
        } catch (Exception ignored) {
            DiagnosticLog.record(context, "Could not queue or schedule message. Check SMS and network permissions.");
            Notices.problem(context, "Could not queue a message. Open Spendora Capture to check activity.");
        }
    }
}
