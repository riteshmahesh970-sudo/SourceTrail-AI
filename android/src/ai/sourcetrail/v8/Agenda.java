package ai.sourcetrail.v8;

import android.content.*;
import android.net.Uri;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.time.*;
import org.json.*;

/** Only the document selected in Android's Create Document picker can be updated. */
final class Agenda {
    private static final int WRITE=Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
    static void forget(Context c){
        SharedPreferences p=Alarm.prefs(c);
        String old=p.getString("file","");
        p.edit().remove("writtenAgenda").remove("file").remove("exported").remove("agendaProblem").apply();
        if(!old.isEmpty())try{
            c.getContentResolver().releasePersistableUriPermission(Uri.parse(old),WRITE);
        }catch(RuntimeException ignored){}
    }
    static synchronized void attach(Context c,Uri uri){
        if(!Alarm.prefs(c).getBoolean("enabled",false))throw new IllegalStateException();
        c.getContentResolver().takePersistableUriPermission(uri,WRITE);
        if(!uri.toString().equals(Alarm.prefs(c).getString("file","")))forget(c);
        Alarm.prefs(c).edit().putString("file",uri.toString()).apply();
    }
    static synchronized boolean refresh(Context c,boolean force){
        SharedPreferences p=Alarm.prefs(c);
        String file=p.getString("file","");
        if(!p.getBoolean("enabled",false)||file.isEmpty()||!Alarm.allowed(c))return false;
        try{
            String text=Schedule.agenda(new JSONObject(p.getString("data","{}")),LocalDate.now());
            if(!force&&text.equals(p.getString("writtenAgenda",""))&&!p.getBoolean("agendaProblem",false))return true;
            try(OutputStream out=c.getContentResolver().openOutputStream(Uri.parse(file),"wt")){
                if(out==null)throw new IOException();
                out.write(text.getBytes(StandardCharsets.UTF_8));
            }
            if(file.equals(p.getString("file","")))p.edit().putString("writtenAgenda",text)
                .putLong("exported",System.currentTimeMillis()).putBoolean("agendaProblem",false).apply();
            return true;
        }catch(Exception e){
            if(file.equals(p.getString("file","")))p.edit().putBoolean("agendaProblem",true).apply();
            return false;
        }
    }
}
