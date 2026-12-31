package app.kept.planner;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Wakes up when a reminder is due, and after anything that makes Android forget or misplace its alarms. */
public class AlarmReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        Alarms.ringAndArm(context);
    }
}
