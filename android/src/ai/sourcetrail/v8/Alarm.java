package ai.sourcetrail.v8;

import android.app.*;
import android.content.*;
import java.time.*;
import org.json.*;

public class Alarm extends BroadcastReceiver {
    static final String ACTION="ai.sourcetrail.v9.REMIND", SNOOZE=ACTION+".LATER", CHANNEL="planner8";
    static SharedPreferences prefs(Context c){return c.getSharedPreferences("alarms",0);}
    static PendingIntent trigger(Context c){
        return PendingIntent.getBroadcast(c,18,new Intent(c,Alarm.class).setAction(ACTION),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
    }
    static boolean allowed(Context c){
        NotificationManager n=c.getSystemService(NotificationManager.class);
        NotificationChannel channel=n.getNotificationChannel(CHANNEL);
        return n.areNotificationsEnabled()&&(channel==null||channel.getImportance()!=NotificationManager.IMPORTANCE_NONE);
    }
    static synchronized void stop(Context c){
        Agenda.forget(c);
        prefs(c).edit().clear().apply();
        Recovery.cancel(c);
        c.getSystemService(AlarmManager.class).cancel(trigger(c));
        c.getSystemService(NotificationManager.class).cancelAll();
    }
    static synchronized void repair(Context c,boolean resetClock)throws JSONException{
        SharedPreferences p=prefs(c);
        if(!p.getBoolean("enabled",false))return;
        if(!allowed(c)){stop(c);return;}
        Instant instant=Instant.now();
        long now=instant.toEpochMilli(),last=resetClock?now:p.getLong("last",now);
        long snooze=p.getLong("later",0);
        Schedule.Window events=Schedule.scan(new JSONObject(p.getString("data","{}")),
            p.getString("time","08:00"),last,instant,ZoneId.systemDefault(),snooze);
        boolean backup=Recovery.ensure(c);
        boolean late=events.missed!=null&&now-events.missed.epoch>60000;
        if(events.missed!=null)deliver(c,events.missed,late);
        Schedule.Next next=events.future;
        p.edit().putLong("last",now).putLong("due",next.epoch).putBoolean("support",backup)
            .putLong("later",snooze<=now?0:snooze).putInt("late",p.getInt("late",0)+(late?1:0)).apply();
        c.getSystemService(AlarmManager.class).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,next.epoch,trigger(c));
    }
    static synchronized void update(Context c,String key,String value)throws JSONException {
        SharedPreferences p=prefs(c);
        if(p.getBoolean("enabled",false))repair(c,false);
        p.edit().putString(key,value).putBoolean("enabled",true).apply();
        repair(c,true);
    }
    static void deliver(Context c,Schedule.Next event,boolean late){
        NotificationManager manager=c.getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel(CHANNEL,"Planner reminders",NotificationManager.IMPORTANCE_DEFAULT));
        PendingIntent launch=PendingIntent.getActivity(c,1,new Intent(c,MainActivity.class),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        int id=(int)(event.epoch/60000);
        PendingIntent later=PendingIntent.getBroadcast(c,id,new Intent(c,Alarm.class).setAction(SNOOZE).putExtra("id",id),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        Notification n=new Notification.Builder(c,CHANNEL)
            .setSmallIcon(android.R.drawable.ic_popup_reminder).setContentTitle(late?"Missed · "+event.title:event.title)
            .setContentText(event.detail).setStyle(new Notification.BigTextStyle().bigText(event.detail))
            .addAction(new Notification.Action.Builder((android.graphics.drawable.Icon)null,"Remind in 15 min",later).build())
            .setVisibility(Notification.VISIBILITY_PRIVATE).setContentIntent(launch).setAutoCancel(true).build();
        manager.notify(id,n);
    }
    @Override public void onReceive(Context c, Intent intent){
        if(!prefs(c).getBoolean("enabled",false))return;
        PendingResult pending=goAsync();
        new Thread(()->{
            try{
                String action=intent.getAction();
                synchronized(Alarm.class){
                    if(!prefs(c).getBoolean("enabled",false))return;
                    if(SNOOZE.equals(action)){
                        prefs(c).edit().putLong("later",System.currentTimeMillis()+900000L).apply();
                        c.getSystemService(NotificationManager.class).cancel(intent.getIntExtra("id",0));
                    }
                    repair(c,Intent.ACTION_TIMEZONE_CHANGED.equals(action)||Intent.ACTION_TIME_CHANGED.equals(action));
                }
                Agenda.refresh(c,false);
            }catch(Exception failed){Recovery.ensure(c);}
            finally{pending.finish();}
        },"Reminder check").start();
    }
}
