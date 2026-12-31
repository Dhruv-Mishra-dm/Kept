package app.kept.planner;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Rings the reminders. The app hands over the whole list for the coming weeks, and from then on Android's own
 * alarm clock does the work: no internet, no running app. Times are kept as local clock times ("06:00"), so they
 * stay right after travelling.
 */
@CapacitorPlugin(name = "Alarms", permissions = @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }))
public class Alarms extends Plugin {

    private static final String CHANNEL = "reminders";
    /** How many alarms wait in Android at once. Each one that rings sets the next ones. */
    private static final int WAITING = 40;
    /** After a restart, reminders missed for less long than this are still shown. */
    private static final long LATE = TimeUnit.HOURS.toMillis(12);

    // ---- Called from the app

    /**
     * Takes the app's list: [{ id, title, body, at: "2027-01-01T06:00:00" }], sorted by time.
     * `synced` says that the computer knows every change made on this phone, `swapped` when the two last spoke.
     */
    @PluginMethod
    public void set(PluginCall call) {
        try {
            fromApp(getContext(), call.getArray("items", new JSArray()), call.getBoolean("synced", false), call.getLong("swapped", 0L));
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    /** From now on, new reminders are fetched from the computer while the app is closed. */
    @PluginMethod
    public void follow(PluginCall call) {
        Fetch.follow(getContext(), call.getString("key"), call.getArray("urls", new JSArray()).toString());
        call.resolve();
    }

    @PluginMethod
    public void unfollow(PluginCall call) {
        Fetch.unfollow(getContext());
        prefs(getContext()).edit().remove("computer").commit();
        call.resolve();
    }

    @PluginMethod
    public void state(PluginCall call) {
        call.resolve(state());
    }

    /** How many reminders are still to come. */
    @PluginMethod
    public void waiting(PluginCall call) {
        try {
            JSONArray items = items(prefs(getContext()));
            int count = 0;
            for (int i = 0; i < items.length(); i++) if (instant(items.getJSONObject(i)) > System.currentTimeMillis()) count++;
            call.resolve(new JSObject().put("count", count));
        } catch (JSONException e) {
            call.reject(e.getMessage());
        }
    }

    @PluginMethod
    public void allow(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) requestPermissionForAlias("notifications", call, "allowed");
        else call.resolve(state());
    }

    @PermissionCallback
    private void allowed(PluginCall call) {
        call.resolve(state());
    }

    /** Goes the same way as a real reminder, so it shows whether this phone lets them through. */
    @PluginMethod
    public void test(PluginCall call) {
        try {
            JSONObject test = new JSONObject();
            test.put("id", "test").put("title", "Reminders work").put("body", "This was a test.").put("at", LocalDateTime.now().plusMinutes(1).toString());
            prefs(getContext()).edit().putString("test", new JSONArray().put(test).toString()).commit();
            arm(getContext());
            call.resolve();
        } catch (JSONException e) {
            call.reject(e.getMessage());
        }
    }

    /** Android's own question whether this app may keep working in the background. */
    @PluginMethod
    public void unrestrict(PluginCall call) {
        getActivity().startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getContext().getPackageName())));
        call.resolve();
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        getActivity().startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName()));
        call.resolve();
    }

    private JSObject state() {
        Context c = getContext();
        channel(c);
        NotificationManager notifications = c.getSystemService(NotificationManager.class);
        JSObject state = new JSObject();
        state.put("notifications", notifications.areNotificationsEnabled() && notifications.getNotificationChannel(CHANNEL).getImportance() != NotificationManager.IMPORTANCE_NONE);
        state.put("exact", exact(c));
        state.put("unrestricted", c.getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(c.getPackageName()));
        return state;
    }

    // ---- Works without the app

    private static synchronized void fromApp(Context c, JSONArray items, boolean synced, long swapped) throws JSONException {
        for (int i = 0; i < items.length(); i++) instant(items.getJSONObject(i)); // refuse a list that cannot be read later
        ring(c); // anything due this very moment is still on the old list
        SharedPreferences prefs = prefs(c);
        SharedPreferences.Editor edit = prefs.edit().putString("items", items.toString()).putBoolean("synced", synced);
        // What the app knows right after speaking to the computer, the computer knows too.
        if (swapped != prefs.getLong("swapped", 0)) edit.putLong("swapped", swapped).putStringSet("known", ids(items));
        edit.commit();
        arm(c);
    }

    /** Takes the computer's list, fetched while the app was closed. */
    static synchronized void fromComputer(Context c, JSONArray items) throws JSONException {
        for (int i = 0; i < items.length(); i++) instant(items.getJSONObject(i));
        ring(c);
        prefs(c).edit().putString("computer", items.toString()).putLong("fetched", System.currentTimeMillis()).commit();
        arm(c);
    }

    /**
     * What should ring. The app's own list, unless the computer has been asked since the app last spoke to it. Then the
     * computer knows better, except for changes made here that it has not seen: something ticked off on the way home.
     * In that case the app's list stays, and only reminders that are new on the computer are added.
     */
    private static JSONArray items(SharedPreferences prefs) throws JSONException {
        JSONArray app = new JSONArray(prefs.getString("items", "[]"));
        JSONArray test = new JSONArray(prefs.getString("test", "[]"));
        List<JSONObject> all = new ArrayList<>();
        boolean newer = prefs.contains("computer") && prefs.getLong("fetched", 0) > prefs.getLong("swapped", 0);
        boolean unseen = !prefs.getBoolean("synced", false);
        if (!newer || unseen) for (int i = 0; i < app.length(); i++) all.add(app.getJSONObject(i));
        if (newer) {
            Set<String> known = new HashSet<>();
            if (unseen) {
                known.addAll(prefs.getStringSet("known", Set.of()));
                known.addAll(ids(app));
            }
            JSONArray computer = new JSONArray(prefs.getString("computer", "[]"));
            for (int i = 0; i < computer.length(); i++) if (!known.contains(computer.getJSONObject(i).getString("id"))) all.add(computer.getJSONObject(i));
        }
        for (int i = 0; i < test.length(); i++) all.add(test.getJSONObject(i));
        all.sort(Comparator.comparing((item) -> item.optString("at")));
        return new JSONArray(all);
    }

    private static Set<String> ids(JSONArray items) throws JSONException {
        Set<String> ids = new HashSet<>();
        for (int i = 0; i < items.length(); i++) ids.add(items.getJSONObject(i).getString("id"));
        return ids;
    }

    /** Shows everything that has come due since the last time, then sets the next alarms. */
    static synchronized void ringAndArm(Context c) {
        try {
            ring(c);
            arm(c);
        } catch (JSONException e) {
            throw new IllegalStateException(e); // the list is checked before it is saved
        }
    }

    private static synchronized void ring(Context c) throws JSONException {
        SharedPreferences prefs = prefs(c);
        long now = System.currentTimeMillis();
        // A clock that was ahead and has been put right must not silence everything until then.
        long since = Math.max(Math.min(prefs.getLong("rungUntil", now), now), now - LATE);
        prefs.edit().putLong("rungUntil", now).commit();
        JSONArray items = items(prefs);
        for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.getJSONObject(i);
            long at = instant(item);
            if (at > since && at <= now) show(c, item, at, now);
        }
    }

    private static synchronized void arm(Context c) throws JSONException {
        AlarmManager alarms = c.getSystemService(AlarmManager.class);
        JSONArray items = items(prefs(c));
        long now = System.currentTimeMillis();
        long last = 0;
        int slot = 0;
        for (int i = 0; i < items.length() && slot < WAITING; i++) {
            long at = instant(items.getJSONObject(i));
            if (at <= now || at == last) continue; // reminders for the same minute share one alarm
            last = at;
            PendingIntent ring = slot(c, slot++);
            // The same kind of alarm as the phone's Clock app. Android delivers it on time even while the phone sleeps.
            if (exact(c)) alarms.setAlarmClock(new AlarmManager.AlarmClockInfo(at, open(c)), ring);
            else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, ring);
        }
        while (slot < WAITING) alarms.cancel(slot(c, slot++));
    }

    private static void show(Context c, JSONObject item, long at, long now) throws JSONException {
        channel(c);
        boolean late = now - at > TimeUnit.MINUTES.toMillis(5);
        Notification note = new Notification.Builder(c, CHANNEL)
            .setSmallIcon(R.drawable.ic_reminder)
            .setContentTitle(item.getString("title"))
            .setContentText(late ? "This was due at " + item.getString("at").substring(11, 16) + "." : item.optString("body"))
            .setWhen(at)
            .setShowWhen(true)
            .setAutoCancel(true)
            .setCategory(Notification.CATEGORY_REMINDER)
            .setContentIntent(open(c))
            .build();
        c.getSystemService(NotificationManager.class).notify(item.getString("id"), 1, note);
    }

    private static void channel(Context c) {
        NotificationChannel channel = new NotificationChannel(CHANNEL, "Reminders", NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription("Tasks and habits at their time, and the end of a focus session");
        channel.enableVibration(true);
        c.getSystemService(NotificationManager.class).createNotificationChannel(channel);
    }

    private static boolean exact(Context c) {
        return Build.VERSION.SDK_INT < 31 || c.getSystemService(AlarmManager.class).canScheduleExactAlarms();
    }

    private static long instant(JSONObject item) throws JSONException {
        return LocalDateTime.parse(item.getString("at")).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
    }

    /** Readable before the first unlock, so a phone that restarted overnight still rings in the morning. */
    private static SharedPreferences prefs(Context c) {
        return c.createDeviceProtectedStorageContext().getSharedPreferences("reminders", Context.MODE_PRIVATE);
    }

    private static PendingIntent slot(Context c, int slot) {
        return PendingIntent.getBroadcast(c, slot, new Intent(c, AlarmReceiver.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent open(Context c) {
        return PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE);
    }
}
