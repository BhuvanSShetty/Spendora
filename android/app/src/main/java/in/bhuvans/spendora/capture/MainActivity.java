package in.bhuvans.spendora.capture;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.text.InputType;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import org.json.JSONObject;
import java.util.Locale;

public final class MainActivity extends Activity {
    private static final int BG = Color.rgb(11,14,13), SURFACE = Color.rgb(27,32,30), TEXT = Color.rgb(240,244,241), MUTED = Color.rgb(165,177,170), GREEN = Color.rgb(158,210,183);
    private EditText keyInput;
    private TextView status, pending, keyState, smsState, captureState, notificationState, activity;
    private Button connect;
    private boolean busy;
    private SecureStore store;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable refreshLog = new Runnable() { public void run() { updateActivity(); handler.postDelayed(this, 3000); } };
    private int dp(float x) { return (int)(x * getResources().getDisplayMetrics().density + .5f); }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state); store = new SecureStore(this);
        getWindow().setStatusBarColor(BG); getWindow().setNavigationBarColor(BG);
        ScrollView scroll = new ScrollView(this); scroll.setFillViewport(true); scroll.setBackgroundColor(BG);
        LinearLayout root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL); root.setPadding(dp(22), dp(32), dp(22), dp(36));
        scroll.addView(root); setContentView(scroll);
        root.addView(text("SPENDORA  /  CAPTURE", 12, GREEN, true));
        add(root, text("Your spending,\nwithout the typing.", 30, TEXT, true), 12);
        TextView intro = text("Connect your account and allow SMS access to capture new messages with a rupee amount.", 14, MUTED, false); intro.setLineSpacing(dp(3), 1f); add(root, intro, 12);
        LinearLayout card = card(root, "1  Connect your account");
        TextView explanation = text("Create a capture key in Spendora → Connections. It sends captures to the account that created the key.", 13, MUTED, false); explanation.setLineSpacing(dp(2), 1); add(card, explanation, 8);
        Button open = button("Open Spendora Connections", false); add(card, open, 14); open.setOnClickListener(v -> openWeb(CaptureClient.SETTINGS));
        keyState = text("", 13, GREEN, true); add(card, keyState, 18);
        keyInput = new EditText(this); keyInput.setSingleLine(true); keyInput.setTextColor(TEXT); keyInput.setHintTextColor(MUTED); keyInput.setHint("Paste a capture key");
        keyInput.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD); styleInput(keyInput); add(card, keyInput, 8);
        TextView keyHelp = text("After a successful test the key is stored securely and cleared from this box. Leave it blank to keep the saved key.", 12, MUTED, false); keyHelp.setLineSpacing(dp(2), 1); add(card, keyHelp, 8);
        connect = button("Test and save capture key", true); add(card, connect, 16); connect.setOnClickListener(v -> connect());
        status = text("", 13, MUTED, false); status.setLineSpacing(dp(2), 1); add(card, status, 12);
        LinearLayout permission = card(root, "2  Allow message capture");
        TextView privacy = text("Spendora checks every new incoming SMS for an Rs, INR or ₹ amount. Matching messages, including personal messages, are sent in full with the sender to your Spendora account. Common OTP and failed-payment messages are excluded, but filters are not perfect. Existing SMS history is not read.", 13, MUTED, false); privacy.setLineSpacing(dp(3), 1); add(permission, privacy, 10);
        smsState = text("", 13, TEXT, true); add(permission, smsState, 18);
        captureState = text("", 13, TEXT, true); add(permission, captureState, 8);
        Button enable = button("Enable SMS access and capture", true); add(permission, enable, 10); enable.setOnClickListener(v -> {
            getSharedPreferences("capture", 0).edit().putBoolean("broad_capture_allowed", true).apply();
            DiagnosticLog.record(this, "Amount-based capture enabled by user."); requestSmsAccess(); refresh();
        });
        Button pause = button("Pause new message capture", false); add(permission, pause, 9); pause.setOnClickListener(v -> {
            getSharedPreferences("capture", 0).edit().putBoolean("broad_capture_allowed", false).apply();
            DiagnosticLog.record(this, "New message capture paused by user."); status.setText("New message capture is paused. Existing queued messages are unchanged."); refresh();
        });
        Button settings = button("Open Android app settings", false); add(permission, settings, 9); settings.setOnClickListener(v -> openAppSettings());
        TextView permissionHelp = text("If no permission pop-up appears, open app settings and allow SMS. Some Android installers restrict SMS access for downloaded APKs; you may need to allow restricted settings first.", 12, MUTED, false); permissionHelp.setLineSpacing(dp(2), 1); add(permission, permissionHelp, 10);
        notificationState = text("", 13, TEXT, true); add(permission, notificationState, 18);
        Button notifications = button("Enable review notifications", false); add(permission, notifications, 10); notifications.setOnClickListener(v -> requestNotifications());
        TextView notifyHelp = text("After Spendora accepts a transaction, a notification opens the Review inbox, where you can add a remark.", 12, MUTED, false); notifyHelp.setLineSpacing(dp(2), 1); add(permission, notifyHelp, 8);
        LinearLayout action = card(root, "Capture status");
        pending = text("", 13, MUTED, false); add(action, pending, 10);
        Button retry = button("Retry pending messages", false); add(action, retry, 12); retry.setOnClickListener(v -> {
            if (CaptureQueue.hasPending(this)) { try { CaptureJob.schedule(this); status.setText("Retry scheduled when the network is available."); } catch (Exception e) { DiagnosticLog.record(this, "Could not schedule retry; check app permissions."); status.setText("Could not schedule retry. Check the activity log."); } }
            else status.setText("No messages are waiting to send."); updateActivity();
        });
        Button review = button("Open Review inbox", false); add(action, review, 10); review.setOnClickListener(v -> openWeb(CaptureClient.REVIEW));
        LinearLayout logs = card(root, "Recent activity");
        TextView logInfo = text("Status and error codes only. Message content, amounts, senders and keys are not shown here.", 12, MUTED, false); logInfo.setLineSpacing(dp(2), 1); add(logs, logInfo, 8);
        activity = text("", 12, TEXT, false); activity.setLineSpacing(dp(2), 1); add(logs, activity, 14);
        Button clearLog = button("Clear activity", false); add(logs, clearLog, 14); clearLog.setOnClickListener(v -> { DiagnosticLog.clear(this); updateActivity(); });
        Button disconnect = button("Disconnect and remove pending messages", false); add(root, disconnect, 20); disconnect.setOnClickListener(v -> new AlertDialog.Builder(this).setTitle("Disconnect this device?")
            .setMessage("This removes the saved capture key and any messages still waiting to be sent from this device. It does not revoke the key on the website.")
            .setNegativeButton("Cancel", null).setPositiveButton("Disconnect", (dialog, which) -> {
                getSharedPreferences("capture", 0).edit().remove("config").remove("broad_capture_allowed").apply(); CaptureQueue.clear(this);
                keyInput.setText(""); DiagnosticLog.record(this, "Disconnected; unsent queue cleared."); status.setText("Disconnected. Revoke the key in Spendora Connections if you no longer need it."); refresh();
            }).show());
        refresh();
    }
    private void connect() {
        if (busy) return;
        String entered = keyInput.getText().toString().trim();
        try {
            String token = entered;
            if (token.isEmpty()) { JSONObject old = store.config(); token = old == null ? "" : old.optString("token", ""); }
            if (token.isEmpty()) { status.setText("Paste the capture key created in Spendora Connections."); return; }
            if (token.contains("\n") || token.contains("\r") || token.length() > 1024) { status.setText("Check the capture key."); return; }
            final String tokenToSave = token;
            busy = true; connect.setEnabled(false); status.setText("Testing your capture key…"); DiagnosticLog.record(this, "Testing capture connection.");
            new Thread(() -> {
                try {
                    CaptureClient.Result result = CaptureClient.post("/v1/capture-tests", tokenToSave, new JSONObject(), null);
                    if (result.status != 200) { DiagnosticLog.record(this, "Connection test failed (HTTP " + result.status + ")."); runOnUiThread(() -> finishConnect("Could not verify the key (HTTP " + result.status + "). Check the key in Spendora.", false)); return; }
                    store.saveConfig(tokenToSave, ""); DiagnosticLog.record(this, "Capture key verified and saved securely.");
                    runOnUiThread(() -> { keyInput.setText(""); finishConnect("Key saved and connected. Check SMS access below.", true); });
                } catch (Exception e) { DiagnosticLog.record(this, "Connection test failed: network, TLS, or storage error."); runOnUiThread(() -> finishConnect("Could not connect or save the key. Check your internet connection and activity log, then retry.", false)); }
            }).start();
        } catch (Exception e) { DiagnosticLog.record(this, "Cannot read saved connection."); status.setText("Could not access the saved key. Paste a new one to reconnect."); }
    }
    private void finishConnect(String message, boolean success) {
        busy = false; connect.setEnabled(true); status.setText(message); refresh();
        if (success) {
            if (CaptureQueue.hasPending(this)) try { CaptureJob.schedule(this); } catch (Exception ignored) { DiagnosticLog.record(this, "Could not schedule pending upload."); }
            if (!getSharedPreferences("capture", 0).getBoolean("broad_capture_allowed", false)) status.setText("Key saved. Read the SMS disclosure below, then enable capture.");
        }
    }
    private void requestSmsAccess() {
        if (checkSelfPermission(Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED) { status.setText("SMS access is already allowed."); refresh(); return; }
        boolean asked = getSharedPreferences("capture", 0).getBoolean("sms_asked", false);
        if (asked && !shouldShowRequestPermissionRationale(Manifest.permission.RECEIVE_SMS)) {
            DiagnosticLog.record(this, "SMS permission needs attention in Android settings.");
            new AlertDialog.Builder(this).setTitle("Allow SMS access")
                .setMessage("Android is not showing the SMS permission prompt. Open app settings → Permissions → SMS → Allow. If SMS is unavailable, the APK installer may have restricted this permission.")
                .setNegativeButton("Cancel", null).setPositiveButton("Open settings", (d, w) -> openAppSettings()).show(); return;
        }
        getSharedPreferences("capture", 0).edit().putBoolean("sms_asked", true).apply();
        DiagnosticLog.record(this, "Requesting SMS permission from Android.");
        requestPermissions(new String[]{Manifest.permission.RECEIVE_SMS}, 10);
    }
    private void requestNotifications() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 11);
        else { status.setText("Notification permission is already allowed. Check Android notification settings if alerts are hidden."); refresh(); }
    }
    @Override public void onRequestPermissionsResult(int request, String[] permissions, int[] grants) {
        super.onRequestPermissionsResult(request, permissions, grants);
        boolean granted = grants.length > 0 && grants[0] == PackageManager.PERMISSION_GRANTED;
        if (request == 10) {
            DiagnosticLog.record(this, granted ? "SMS permission granted." : "SMS permission not granted; open Android app settings.");
            status.setText(granted ? "SMS access enabled. New messages can now be checked." : "SMS permission not granted. Use Open Android app settings to check Permissions → SMS.");
            if (granted) requestNotifications();
        } else if (request == 11) {
            DiagnosticLog.record(this, granted ? "Notification permission granted." : "Notification permission not granted; capture can still work.");
        }
        refresh();
    }
    @Override protected void onResume() { super.onResume(); if (pending != null) { refresh(); handler.post(refreshLog); } }
    @Override protected void onPause() { handler.removeCallbacks(refreshLog); super.onPause(); }
    private void refresh() {
        try { keyState.setText(store.config() == null ? "Capture key: not connected" : "Capture key: saved securely"); }
        catch (Exception e) { keyState.setText("Capture key: unavailable; reconnect"); }
        boolean sms = checkSelfPermission(Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED;
        smsState.setText(sms ? "SMS access: allowed" : "SMS access: not allowed"); smsState.setTextColor(sms ? GREEN : TEXT);
        boolean enabled = getSharedPreferences("capture", 0).getBoolean("broad_capture_allowed", false);
        captureState.setText(enabled ? "Amount-based capture: enabled" : "Amount-based capture: paused"); captureState.setTextColor(enabled ? GREEN : TEXT);
        boolean notify = Build.VERSION.SDK_INT < 33 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
        notificationState.setText(notify ? "Notifications: permission allowed" : "Notifications: permission not allowed"); notificationState.setTextColor(notify ? GREEN : TEXT);
        updateActivity();
    }
    private void updateActivity() {
        if (pending == null || activity == null) return;
        int count = CaptureQueue.pending(this).length;
        pending.setText(String.format(Locale.US, "%d message%s waiting to send", count, count == 1 ? "" : "s"));
        activity.setText(DiagnosticLog.recent(this));
    }
    private void openAppSettings() { try { startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))); } catch (Exception e) { status.setText("Open Android Settings → Apps → Spendora Capture → Permissions."); } }
    private void openWeb(String url) { try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception e) { status.setText("No browser available to open Spendora."); } }
    private TextView text(String value, int size, int color, boolean bold) { TextView t = new TextView(this); t.setText(value); t.setTextColor(color); t.setTextSize(size); if (bold) t.setTypeface(Typeface.DEFAULT, Typeface.BOLD); return t; }
    private GradientDrawable shape(int color, int radius) { GradientDrawable d = new GradientDrawable(); d.setColor(color); d.setCornerRadius(dp(radius)); return d; }
    private void add(LinearLayout parent, View child, int top) { LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2); lp.topMargin = dp(top); parent.addView(child, lp); }
    private LinearLayout card(LinearLayout root, String heading) { LinearLayout c = new LinearLayout(this); c.setOrientation(LinearLayout.VERTICAL); c.setPadding(dp(18), dp(18), dp(18), dp(18)); c.setBackground(shape(SURFACE, 14)); add(root, c, 24); c.addView(text(heading, 19, TEXT, true)); return c; }
    private void styleInput(EditText input) { input.setPadding(dp(12), dp(12), dp(12), dp(12)); input.setTextSize(14); input.setBackground(shape(Color.rgb(40,46,43), 8)); }
    private Button button(String label, boolean primary) { Button b = new Button(this); b.setText(label); b.setTextSize(13); b.setAllCaps(false); b.setMinHeight(dp(46)); b.setTextColor(primary ? BG : TEXT); b.setBackground(shape(primary ? GREEN : Color.rgb(42,48,45), 8)); return b; }
}
