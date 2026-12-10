package in.bhuvans.spendora.capture;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;

final class Notices {
    private static final String CHANNEL = "capture_updates";
    static void problem(Context c, String message) { show(c, "Spendora needs attention", message, false, 1001); }
    static void captured(Context c, String id) { show(c, "Ready to review", "A transaction message was captured. Tap to review and add a remark.", true, id.hashCode()); }
    private static void show(Context c, String title, String text, boolean review, int id) {
        try {
            NotificationManager manager = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            manager.createNotificationChannel(new NotificationChannel(CHANNEL, "Capture updates", NotificationManager.IMPORTANCE_DEFAULT));
            Intent target = review ? new Intent(Intent.ACTION_VIEW, Uri.parse(CaptureClient.REVIEW)) : new Intent(c, MainActivity.class);
            PendingIntent pending = PendingIntent.getActivity(c, id, target, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            Notification note = new Notification.Builder(c, CHANNEL).setSmallIcon(android.R.drawable.stat_notify_chat)
                .setContentTitle(title).setContentText(text).setStyle(new Notification.BigTextStyle().bigText(text))
                .setAutoCancel(true).setContentIntent(pending).build();
            manager.notify(id, note);
        } catch (SecurityException ignored) { }
    }
}
