package ai.sourcetrail.v8;

import java.time.*;
import org.json.*;

/** Evaluate local wall-clock reminders, including a bounded replay window for late alarms. */
final class Schedule {
    static final class Next {
        final long epoch;
        final String title,detail;
        final int count;
        Next(long epoch,String title,String detail){ this(epoch,title,detail,1); }
        Next(long epoch,String title,String detail,int count) {
            this.epoch=epoch; this.title=title; this.detail=detail; this.count=count;
        }
    }
    static final class Window {
        Next future,missed;
        final long lower,now;
        Window(long previous,long instant) {
            now=instant;
            lower=Math.max(now-86400000L,Math.min(previous,now));
        }
        void add(long time,String title,String detail) {
            if(time<=lower)return;
            if(time>now) {
                if(future==null||time<future.epoch)future=new Next(time,title,detail);
                else if(time==future.epoch)future=group(time,future.count+1);
            } else if(missed==null)missed=new Next(time,title,detail);
            else missed=group(Math.min(time,missed.epoch),missed.count+1);
        }
        Next group(long t,int count) {
            return new Next(t,"SourceTrail reminders",count+" reminders · Open SourceTrail to review",count);
        }
    }
    static boolean contains(JSONArray days, String key) {
        if(days!=null)for(int i=0;i<days.length();i++)if(key.equals(days.optString(i)))return true;
        return false;
    }
    static boolean open(JSONObject task, LocalDate day) throws JSONException {
        LocalDate since=LocalDate.parse(task.getString("date"));
        if(day.isBefore(since)||contains(task.optJSONArray("done"),day.toString())||
           contains(task.optJSONArray("skip"),day.toString()))return false;
        switch(task.getString("repeat")) {
            case "daily": return true;
            case "weekly": return day.getDayOfWeek()==since.getDayOfWeek();
            case "weekdays": return day.getDayOfWeek().getValue()<=5;
            case "monthly": return day.getDayOfMonth()==Math.min(since.getDayOfMonth(),day.lengthOfMonth());
            default: return day.equals(since);
        }
    }
    static JSONArray list(JSONObject plan,String name) {
        JSONArray items=plan.optJSONArray(name);
        return items==null?new JSONArray():items;
    }
    static long at(LocalDate d, LocalTime t,ZoneId z){return d.atTime(t).atZone(z).toInstant().toEpochMilli();}
    static Window scan(JSONObject plan,String time,long previous,Instant now,ZoneId zone,long snooze) throws JSONException {
        Window w=new Window(previous,now.toEpochMilli());
        LocalDate today=now.atZone(zone).toLocalDate();
        LocalTime briefing=LocalTime.parse(time);
        JSONArray tasks=list(plan,"tasks"),follow=list(plan,"follow"),bills=list(plan,"bills"),trips=list(plan,"trips");
        for(int i=0;i<bills.length();i++){
            JSONObject bill=bills.getJSONObject(i);
            LocalDate d=LocalDate.parse(bill.getString("day"));
            if(!bill.optBoolean("check")){
                w.add(at(d.minusDays(1),LocalTime.of(18,0),zone),"Bill due tomorrow","Review your scheduled bill. No automatic debit.");
                w.add(at(d,LocalTime.of(9,0),zone),"Bill due today","Check your biller before authorizing a payment.");
            }
        }
        for(int i=0;i<trips.length();i++){
            JSONObject trip=trips.getJSONObject(i);
            LocalDate d=LocalDate.parse(trip.getString("day"));
            boolean booked=trip.optBoolean("booked");
            w.add(at(d.minusDays(1),LocalTime.of(18,0),zone),"Travel tomorrow",
                booked?"Check your ticket and departure time.":"Review your unbooked trip.");
            if(!trip.optString("time").isEmpty()){
                long departure=at(d,LocalTime.parse(trip.getString("time")),zone);
                w.add(departure-7200000L,"Trip reminder","Check departure status and ticket details.");
            }else w.add(at(d,LocalTime.of(7,0),zone),"Travel today","Check your departure and ticket details.");
        }
        for(int delta=-2;delta<=2;delta++){
            LocalDate day=today.plusDays(delta);
            long slot=at(day,briefing,zone);
            int n=0,due=0,owed=0,travel=0;
            for(int i=0;i<tasks.length();i++){
                JSONObject t=tasks.getJSONObject(i);
                if(!open(t,day))continue;
                n++;
                String kind=t.optString("kind");
                if(!kind.equals("at")&&!kind.equals("by"))continue;
                LocalDateTime start=day.atStartOfDay().plusMinutes(t.getInt("time"));
                w.add(start.atZone(zone).toInstant().minusSeconds(600).toEpochMilli(),
                    kind.equals("by")?"Deadline":"Appointment",t.getString("title")+" · "+start.toLocalTime());
            }
            if(slot<=w.lower)continue;
            String date=day.toString();
            for(int i=0;i<follow.length();i++)if(follow.optString(i).compareTo(date)<=0)due++;
            for(int i=0;i<bills.length();i++){
                JSONObject b=bills.getJSONObject(i);
                if(b.optBoolean("check")||b.getString("day").compareTo(date)<=0)owed++;
            }
            for(int i=0;i<trips.length();i++)if(date.equals(trips.getJSONObject(i).getString("day")))travel++;
            w.add(slot,"Daily briefing",n+" open tasks · "+plan.optInt("low")+" low-stock items · "+
                due+" follow-ups due · "+owed+" bills to review · "+travel+" trips today");
        }
        if(snooze>0)w.add(snooze,"Snoozed reminder","Open SourceTrail to review your plan.");
        return w;
    }
    static String agenda(JSONObject plan,LocalDate day)throws JSONException{
        java.util.List<String> lines=new java.util.ArrayList<>();
        JSONArray tasks=list(plan,"tasks"),bills=list(plan,"bills"),trips=list(plan,"trips"),follow=list(plan,"follow");
        int owed=0,due=0;
        String date=day.toString();
        for(int i=0;i<tasks.length();i++){
            JSONObject t=tasks.getJSONObject(i);
            if(!open(t,day))continue;
            String kind=t.optString("kind");
            String when=kind.equals("any")?"Flexible":LocalTime.MIDNIGHT.plusMinutes(t.getInt("time")).toString()+
                (kind.equals("by")?" deadline":" appointment");
            lines.add(when+" · "+t.getString("title").replace('\n',' ').replace('\r',' '));
        }
        for(int i=0;i<trips.length();i++){
            JSONObject trip=trips.getJSONObject(i);
            if(date.equals(trip.optString("day")))lines.add((trip.optString("time").isEmpty()?"Travel":trip.optString("time"))+
                (trip.optBoolean("booked")?" · Verify departure":" · Review unbooked trip"));
        }
        for(int i=0;i<bills.length();i++){
            JSONObject bill=bills.getJSONObject(i);
            if(bill.optBoolean("check")||bill.optString("day").compareTo(date)<=0)owed++;
        }
        for(int i=0;i<follow.length();i++)if(follow.optString(i).compareTo(date)<=0)due++;
        java.util.Collections.sort(lines);
        return "SourceTrail · "+date+"\n\n"+owed+" bills to review · "+due+" follow-ups due · "+
            plan.optInt("low")+" low-stock items\n\n"+(lines.isEmpty()?"No open tasks or trips":String.join("\n",lines))+"\n";
    }
    static Next next(JSONObject plan,String time,Instant now,ZoneId zone) throws JSONException {
        return scan(plan,time,now.toEpochMilli(),now,zone,0).future;
    }
}
