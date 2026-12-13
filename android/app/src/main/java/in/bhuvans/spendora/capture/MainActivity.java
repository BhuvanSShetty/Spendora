package in.bhuvans.spendora.capture;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.NotificationManager;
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
import android.text.method.HideReturnsTransformationMethod;
import android.text.method.PasswordTransformationMethod;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ImageView;
import android.text.SpannableString;
import android.text.style.ForegroundColorSpan;
import android.widget.ScrollView;
import android.widget.TextView;
import org.json.JSONObject;
import java.util.Locale;

public final class MainActivity extends Activity {
    private static final int BG=Color.rgb(11,11,11), SURFACE=Color.rgb(25,25,25), SURFACE_2=Color.rgb(37,37,37), TEXT=Color.rgb(241,241,241), MUTED=Color.rgb(177,177,177), GREEN=Color.rgb(139,200,171), PRIMARY=Color.rgb(217,217,217), BORDER=Color.rgb(50,50,50);
    private final Handler handler=new Handler(Looper.getMainLooper());
    private final Runnable ticker=new Runnable() { public void run() { updateStatus(); handler.postDelayed(this, 3000); } };
    private SecureStore store;
    private LinearLayout root;
    private EditText emailInput, passwordInput, confirmationInput;
    private TextView feedback, captureState, permissionState, notificationState, pending, activity;
    private Button submit;
    private boolean registering, busy, showActivity;
    private String displayedConfig;
    private int dp(float n) { return (int)(n*getResources().getDisplayMetrics().density+.5f); }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state); store=new SecureStore(this);
        getWindow().setStatusBarColor(BG); getWindow().setNavigationBarColor(BG);
        if (state != null) registering=state.getBoolean("registering", false);
        render();
    }
    @Override protected void onSaveInstanceState(Bundle state) { state.putBoolean("registering", registering); super.onSaveInstanceState(state); }
    @Override protected void onResume() { super.onResume(); handler.removeCallbacks(ticker); handler.post(ticker); }
    @Override protected void onPause() { handler.removeCallbacks(ticker); super.onPause(); }

    private JSONObject config() { try { return store.config(); } catch (Exception e) { return null; } }
    private boolean signedIn(JSONObject c) { return c!=null && !c.optString("email").isEmpty() && c.optString("token").startsWith("et_android_"); }
    private void render() {
        ScrollView scroll=new ScrollView(this); scroll.setFillViewport(true); scroll.setBackgroundColor(BG);
        root=new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL); root.setPadding(dp(22),dp(28),dp(22),dp(36));
        root.setOnApplyWindowInsetsListener((v,insets)-> { root.setPadding(dp(22),dp(22)+insets.getSystemWindowInsetTop(),dp(22),dp(28)+insets.getSystemWindowInsetBottom()); return insets; });
        scroll.addView(root); setContentView(scroll);
        feedback=null; captureState=null; permissionState=null; notificationState=null; pending=null; activity=null; submit=null;
        displayedConfig=getSharedPreferences("capture",0).getString("config","");
        JSONObject c=config(); if (signedIn(c)) renderDashboard(c); else renderAuth(c);
        root.setAlpha(0f); root.setTranslationY(dp(8)); root.animate().alpha(1f).translationY(0f).setDuration(220).start();
    }
    private void brand() {
        LinearLayout row=new LinearLayout(this); row.setGravity(Gravity.CENTER_VERTICAL);
        ImageView mark=new ImageView(this); mark.setImageResource(R.drawable.ic_app); mark.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        row.addView(mark,new LinearLayout.LayoutParams(dp(38),dp(38)));
        TextView title=text("spendora.",19,TEXT,true); SpannableString wordmark=new SpannableString("spendora."); wordmark.setSpan(new ForegroundColorSpan(GREEN),8,9,0); title.setText(wordmark); LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-2,-2); lp.leftMargin=dp(12); row.addView(title,lp);
        root.addView(row);
    }
    private void renderAuth(JSONObject legacy) {
        brand();
        TextView eyebrow=text("YOUR MONEY, IN MOTION",10,GREEN,true); add(root,eyebrow,30);
        add(root,text(registering?"A little clarity\nstarts here.":"Welcome back\nto Spendora.",27,TEXT,true),10);
        TextView intro=text(registering?"Create your account and bring your transaction alerts together.":"Sign in to connect this phone to your spending workspace.",14,MUTED,false); intro.setLineSpacing(dp(3),1); add(root,intro,12);
        LinearLayout panel=card(root); add(panel,text(registering?"Create account":"Sign in",18,TEXT,true),0);
        add(panel,text("EMAIL ADDRESS",11,MUTED,true),22);
        emailInput=input("you@example.com",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS); emailInput.setAutofillHints("username"); add(panel,emailInput,8);
        add(panel,text("PASSWORD",11,MUTED,true),16);
        passwordInput=input(registering?"At least 12 characters":"Your password",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD); passwordInput.setAutofillHints(registering?"newPassword":"password"); add(panel,passwordField(passwordInput,"password"),8);
        if (registering) { add(panel,text("CONFIRM PASSWORD",11,MUTED,true),16); confirmationInput=input("Repeat your password",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD); confirmationInput.setAutofillHints("newPassword"); add(panel,passwordField(confirmationInput,"confirmation password"),8); }
        submit=button(registering?"Create account and connect":"Sign in and connect",true); add(panel,submit,22); submit.setOnClickListener(v->authenticate());
        feedback=text("",13,MUTED,false); feedback.setLineSpacing(dp(2),1); add(panel,feedback,10);
        Button toggle=button(registering?"Already have an account? Sign in":"New to Spendora? Create account",false); add(root,toggle,14); toggle.setOnClickListener(v->{ if(!busy){registering=!registering;render();} });
        if (legacy!=null && !legacy.optString("token").isEmpty()) {
            LinearLayout old=card(root); add(old,text("Your existing connection",16,TEXT,true),0);
            TextView info=text("Your existing capture key keeps working while you sign in. Send any pending messages before connecting this account.",13,MUTED,false); info.setLineSpacing(dp(2),1); add(old,info,8);
            pending=text("",12,MUTED,false); add(old,pending,12);
            Button retry=button("Retry pending messages",false); add(old,retry,10); retry.setOnClickListener(v->retryPending());
            Button remove=button("Remove pending messages",false); add(old,remove,8); remove.setOnClickListener(v->confirmRemovePending());
        }
        TextView foot=text("Your password is used to sign in and is not stored in this app.",12,MUTED,false); foot.setLineSpacing(dp(2),1); add(root,foot,20);
        updateStatus();
    }
    private void authenticate() {
        if(busy) return;
        final String email=emailInput.getText().toString().trim().toLowerCase(Locale.ROOT);
        final String password=passwordInput.getText().toString();
        if(email.isEmpty() || !android.util.Patterns.EMAIL_ADDRESS.matcher(email).matches()) { feedback.setText("Enter a valid email address."); return; }
        if(password.isEmpty()) { feedback.setText("Enter your password."); return; }
        if(registering && password.length()<12) { feedback.setText("Use at least 12 characters for your password."); return; }
        if(registering && !password.equals(confirmationInput.getText().toString())) { feedback.setText("Passwords do not match."); return; }
        if(CaptureQueue.hasPending(this)) { feedback.setText("Send or remove pending messages before connecting another account."); return; }
        final boolean create=registering;
        busy=true; submit.setEnabled(false); feedback.setText(create?"Creating your account…":"Signing you in…");
        new Thread(()-> {
            String deviceToken=null; boolean saved=false, accountCreated=false;
            try {
                JSONObject credentials=new JSONObject().put("email",email).put("password",password);
                CaptureClient.Result auth=CaptureClient.post(create?"/v1/auth/register":"/v1/auth/sign-in",null,credentials,null);
                if(!auth.success()) { finishAuth(auth.error("Could not sign in"),false,false); return; }
                accountCreated=create;
                String access=new JSONObject(auth.body).getString("access_token");
                CaptureClient.Result device=CaptureClient.post("/v1/android/session",access,new JSONObject(),null);
                if(!device.success()) { finishAuth((accountCreated?"Account created. Sign in to finish connecting. ":"")+device.error("Could not connect this phone"),false,accountCreated); return; }
                deviceToken=new JSONObject(device.body).getString("token");
                if(!deviceToken.startsWith("et_android_")) throw new IllegalStateException("Invalid device connection");
                synchronized(SecureStore.SESSION_LOCK) {
                    if(CaptureQueue.hasPending(this)) throw new IllegalStateException("pending");
                    store.saveAccount(email,deviceToken); saved=true;
                }
                DiagnosticLog.record(this,"Signed in and connected this Android device.");
                finishAuth("",true,false);
            } catch(Exception e) {
                if(!saved && deviceToken!=null) try { CaptureClient.signOut(deviceToken); } catch(Exception ignored) { }
                String message="pending".equals(e.getMessage()) ? "A message arrived while connecting. Send it before trying again." : (accountCreated?"Account created. Sign in to finish connecting.":"Could not connect. Check your internet and try again.");
                finishAuth(message,false,accountCreated);
            }
        }).start();
    }
    private void finishAuth(String message,boolean success,boolean switchToSignIn) { runOnUiThread(()->{ busy=false; if(isFinishing()||isDestroyed()) return; if(success) { registering=false; render(); } else { if(switchToSignIn) { registering=false; render(); } if(submit!=null)submit.setEnabled(true); if(feedback!=null)feedback.setText(message); } }); }

    private void renderDashboard(JSONObject config) {
        brand();
        LinearLayout hero=card(root); hero.setBackground(gradient());
        add(hero,text("YOUR ANDROID WORKSPACE",11,GREEN,true),0);
        add(hero,text("Capture the moment.\nReview when ready.",22,TEXT,true),12);
        TextView hello=text("Signed in as "+config.optString("email"),13,MUTED,false); hello.setLineSpacing(dp(2),1); add(hero,hello,12);
        captureState=text("",13,GREEN,true); add(hero,captureState,18);
        Button review=button("Open review inbox  ↗",true); add(hero,review,18); review.setOnClickListener(v->openWeb(CaptureClient.REVIEW));
        TextView webNote=text("Opens the website; you may be asked to sign in there.",12,MUTED,false); add(hero,webNote,8);
        LinearLayout permission=card(root); add(permission,text("Message capture",18,TEXT,true),0);
        TextView privacy=text("Spendora checks new incoming SMS for currency amounts and transaction wording. Matching messages are sent in full with the sender to your account. Personal messages may still match. Common OTP and failed-payment messages are excluded, but filters are not perfect. Existing SMS history is not read.",13,MUTED,false); privacy.setLineSpacing(dp(3),1); add(permission,privacy,10);
        permissionState=text("",13,TEXT,true); add(permission,permissionState,18);
        Button enable=button("Enable SMS access and capture",true); add(permission,enable,10); enable.setOnClickListener(v->{ if(busy)return; getSharedPreferences("capture",0).edit().putBoolean("broad_capture_allowed",true).apply(); DiagnosticLog.record(this,"Amount-based capture enabled by user."); requestSms(); updateStatus(); });
        Button pause=button("Pause new message capture",false); add(permission,pause,8); pause.setOnClickListener(v->{ if(busy)return; getSharedPreferences("capture",0).edit().putBoolean("broad_capture_allowed",false).apply(); DiagnosticLog.record(this,"New message capture paused by user."); updateStatus(); });
        Button settings=button("Open Android app settings",false); add(permission,settings,8); settings.setOnClickListener(v->openAppSettings());
        TextView hint=text("If no permission pop-up appears, open app settings → Permissions → SMS. Some APK installers restrict SMS access.",12,MUTED,false); hint.setLineSpacing(dp(2),1); add(permission,hint,9);
        notificationState=text("",13,TEXT,true); add(permission,notificationState,18);
        Button notifications=button("Enable review notifications",false); add(permission,notifications,8); notifications.setOnClickListener(v->requestNotifications());
        LinearLayout inbox=card(root); add(inbox,text("Capture activity",18,TEXT,true),0);
        pending=text("",13,MUTED,false); add(inbox,pending,10);
        Button retry=button("Retry pending messages",false); add(inbox,retry,12); retry.setOnClickListener(v->retryPending());
        Button reveal=button(showActivity?"Hide activity":"Show recent activity",false); add(inbox,reveal,8); reveal.setOnClickListener(v->{showActivity=!showActivity;render();});
        if(showActivity) {
            TextView info=text("Status only: no SMS text, amounts, senders or keys.",12,MUTED,false); add(inbox,info,12);
            activity=text("",12,TEXT,false); activity.setLineSpacing(dp(2),1); add(inbox,activity,10);
            Button clear=button("Clear activity",false); add(inbox,clear,12); clear.setOnClickListener(v->{DiagnosticLog.clear(this);updateStatus();});
        }
        feedback=text("",13,MUTED,false); feedback.setLineSpacing(dp(2),1); add(root,feedback,14);
        Button logout=button("Sign out",false); add(root,logout,12); logout.setOnClickListener(v->confirmSignOut());
        updateStatus();
    }
    private void confirmSignOut() {
        if(busy) return;
        int count=CaptureQueue.pending(this).length;
        String message=count>0 ? "There are "+count+" unsent message(s). Signing out revokes this device and removes those pending messages. Continue?" : "This revokes this phone’s capture connection and removes any unsent messages on this phone. Your account and iPhone connections stay active.";
        new AlertDialog.Builder(this).setTitle("Sign out of this phone?").setMessage(message).setNegativeButton("Cancel",null).setPositiveButton("Sign out",(d,w)->signOut()).show();
    }
    private void signOut() {
        JSONObject c=config(); if(!signedIn(c)||busy) return;
        final String token=c.optString("token"); final boolean wasEnabled=getSharedPreferences("capture",0).getBoolean("broad_capture_allowed",false);
        synchronized(SecureStore.SESSION_LOCK) { getSharedPreferences("capture",0).edit().putBoolean("broad_capture_allowed",false).apply(); }
        CaptureJob.cancel(this); busy=true; if(feedback!=null)feedback.setText("Signing out…");
        new Thread(()->{
            try {
                CaptureClient.Result result=CaptureClient.signOut(token);
                if(!result.success() && result.status!=401) throw new IllegalStateException("remote");
                synchronized(SecureStore.SESSION_LOCK) { getSharedPreferences("capture",0).edit().remove("config").remove("broad_capture_allowed").commit(); CaptureQueue.clear(this); }
                DiagnosticLog.record(this,"Signed out and revoked Android device access.");
                runOnUiThread(()->{busy=false; if(!isFinishing()&&!isDestroyed())render();});
            } catch(Exception e) {
                getSharedPreferences("capture",0).edit().putBoolean("broad_capture_allowed",wasEnabled).apply();
                if(CaptureQueue.hasPending(this)) try { CaptureJob.schedule(this); } catch(Exception ignored) { }
                runOnUiThread(()->{busy=false;if(feedback!=null)feedback.setText("Could not sign out. Check your connection and try again.");updateStatus();});
            }
        }).start();
    }
    private void requestSms() {
        if(checkSelfPermission(Manifest.permission.RECEIVE_SMS)==PackageManager.PERMISSION_GRANTED) { if(feedback!=null)feedback.setText("SMS access is already allowed."); updateStatus(); return; }
        boolean asked=getSharedPreferences("capture",0).getBoolean("sms_asked",false);
        if(asked&&!shouldShowRequestPermissionRationale(Manifest.permission.RECEIVE_SMS)) {
            DiagnosticLog.record(this,"SMS permission needs attention in Android settings.");
            new AlertDialog.Builder(this).setTitle("Allow SMS access").setMessage("Android is not showing the permission prompt. Open app settings → Permissions → SMS → Allow. The installer may restrict this permission.").setNegativeButton("Cancel",null).setPositiveButton("Open settings",(d,w)->openAppSettings()).show(); return;
        }
        getSharedPreferences("capture",0).edit().putBoolean("sms_asked",true).apply(); DiagnosticLog.record(this,"Requesting SMS permission from Android."); requestPermissions(new String[]{Manifest.permission.RECEIVE_SMS},10);
    }
    private void requestNotifications() {
        if(Build.VERSION.SDK_INT>=33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED) requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},11);
        else if(feedback!=null) feedback.setText("Check Android notification settings if alerts are hidden.");
    }
    @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] grants) {
        super.onRequestPermissionsResult(request,permissions,grants); boolean granted=grants.length>0&&grants[0]==PackageManager.PERMISSION_GRANTED;
        if(request==10) { DiagnosticLog.record(this,granted?"SMS permission granted.":"SMS permission not granted; open Android app settings."); if(feedback!=null)feedback.setText(granted?"SMS access is enabled.":"SMS access was not granted. Check app settings."); if(granted)requestNotifications(); }
        else if(request==11) DiagnosticLog.record(this,granted?"Notification permission granted.":"Notifications were not allowed; capture can still work.");
        updateStatus();
    }
    private void retryPending() { if(CaptureQueue.hasPending(this)) { try { CaptureJob.schedule(this); if(feedback!=null)feedback.setText("Retry scheduled when a network is available."); } catch(Exception e) { DiagnosticLog.record(this,"Could not schedule retry."); if(feedback!=null)feedback.setText("Could not schedule retry."); } } else if(feedback!=null)feedback.setText("No messages are waiting to send."); updateStatus(); }
    private void confirmRemovePending() { int count=CaptureQueue.pending(this).length; if(count==0) { if(feedback!=null)feedback.setText("There are no pending messages."); return; } new AlertDialog.Builder(this).setTitle("Remove pending messages?").setMessage("This permanently removes "+count+" unsent message(s) from this phone.").setNegativeButton("Cancel",null).setPositiveButton("Remove",(d,w)->{CaptureQueue.clear(this);DiagnosticLog.record(this,"Pending messages removed by user.");updateStatus();}).show(); }
    private void updateStatus() {
        if(!busy && displayedConfig!=null && !displayedConfig.equals(getSharedPreferences("capture",0).getString("config",""))) { render(); return; }
        int count=CaptureQueue.pending(this).length;
        if(pending!=null)pending.setText(String.format(Locale.US,"%d message%s waiting to send",count,count==1?"":"s"));
        if(activity!=null)activity.setText(DiagnosticLog.recent(this));
        if(captureState!=null) {
            boolean sms=checkSelfPermission(Manifest.permission.RECEIVE_SMS)==PackageManager.PERMISSION_GRANTED;
            boolean enabled=getSharedPreferences("capture",0).getBoolean("broad_capture_allowed",false);
            captureState.setText(sms&&enabled?"●  Capture is on":"●  Capture is paused"); captureState.setTextColor(sms&&enabled?GREEN:MUTED);
            if(permissionState!=null)permissionState.setText(sms?"SMS permission  ·  Allowed":"SMS permission  ·  Not allowed");
            boolean notifications=((NotificationManager)getSystemService(NOTIFICATION_SERVICE)).areNotificationsEnabled();
            if(notificationState!=null)notificationState.setText(notifications?"Notifications  ·  Allowed":"Notifications  ·  Not allowed");
        }
    }
    private void openAppSettings() { try {startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+getPackageName())));}catch(Exception e){if(feedback!=null)feedback.setText("Open Android Settings → Apps → Spendora Capture → Permissions.");} }
    private void openWeb(String url) { try {startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(url)));}catch(Exception e){if(feedback!=null)feedback.setText("No browser available to open Spendora.");} }
    private TextView text(String value,int size,int color,boolean bold) {TextView t=new TextView(this);t.setText(value);t.setTextColor(color);t.setTextSize(size);t.setTypeface(Typeface.create(bold?"sans-serif-medium":"sans-serif",Typeface.NORMAL));return t;}
    private GradientDrawable shape(int color,int radius,boolean stroke) {GradientDrawable d=new GradientDrawable();d.setColor(color);d.setCornerRadius(dp(radius));if(stroke)d.setStroke(dp(1),BORDER);return d;}
    private GradientDrawable gradient() {GradientDrawable d=new GradientDrawable(GradientDrawable.Orientation.TL_BR,new int[]{Color.rgb(37,39,38),SURFACE});d.setCornerRadius(dp(20));d.setStroke(dp(1),BORDER);return d;}
    private void add(LinearLayout p,View v,int top) {LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.topMargin=dp(top);p.addView(v,lp);}
    private LinearLayout card(LinearLayout p) {LinearLayout c=new LinearLayout(this);c.setOrientation(LinearLayout.VERTICAL);c.setPadding(dp(18),dp(20),dp(18),dp(20));c.setBackground(shape(SURFACE,20,true));add(p,c,22);return c;}
    private EditText input(String hint,int type) {EditText i=new EditText(this);i.setSingleLine(true);i.setTextColor(TEXT);i.setHintTextColor(MUTED);i.setHint(hint);i.setInputType(type);i.setTypeface(Typeface.create("sans-serif",Typeface.NORMAL));i.setTextSize(14);i.setPadding(dp(14),dp(13),dp(14),dp(13));i.setBackground(shape(SURFACE_2,11,true));return i;}
    // Preserve the field contents and cursor when showing or masking a password.
    private LinearLayout passwordField(EditText field,String description) {
        LinearLayout row=new LinearLayout(this); row.setGravity(Gravity.CENTER_VERTICAL);
        row.setBackground(shape(SURFACE_2,11,true));
        field.setBackgroundColor(Color.TRANSPARENT);
        row.addView(field,new LinearLayout.LayoutParams(0,-2,1));
        TextView toggle=text("Show",13,GREEN,true);
        toggle.setGravity(Gravity.CENTER); toggle.setMinWidth(dp(64)); toggle.setMinHeight(dp(48));
        toggle.setContentDescription("Show "+description); toggle.setClickable(true); toggle.setFocusable(true);
        toggle.setOnClickListener(v->{
            boolean hidden=field.getTransformationMethod() instanceof PasswordTransformationMethod;
            int cursor=field.getSelectionStart();
            field.setTransformationMethod(hidden?HideReturnsTransformationMethod.getInstance():PasswordTransformationMethod.getInstance());
            if(cursor>=0) field.setSelection(Math.min(cursor,field.length()));
            toggle.setText(hidden?"Hide":"Show"); toggle.setContentDescription((hidden?"Hide ":"Show ")+description);
        });
        row.addView(toggle,new LinearLayout.LayoutParams(-2,-1));
        return row;
    }
    private Button button(String label,boolean primary) {Button b=new Button(this);b.setText(label);b.setTextSize(14);b.setTypeface(Typeface.create("sans-serif-medium",Typeface.NORMAL));b.setAllCaps(false);b.setMinHeight(dp(50));b.setTextColor(primary?BG:TEXT);b.setBackground(shape(primary?PRIMARY:SURFACE_2,12,!primary));return b;}
}
