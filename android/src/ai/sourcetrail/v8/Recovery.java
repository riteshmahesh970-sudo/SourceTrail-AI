package ai.sourcetrail.v8;

import android.app.job.*;
import android.content.*;

/** A periodic repair pass independent of AlarmManager. Android chooses its actual execution time. */
public final class Recovery extends JobService {
    private static final int JOB=810;
    static boolean ensure(Context c) {
        try{
            JobScheduler jobs=c.getSystemService(JobScheduler.class);
            if(jobs.getPendingJob(JOB)!=null)return true;
            JobInfo job=new JobInfo.Builder(JOB,new ComponentName(c,Recovery.class))
                .setPersisted(true).setPeriodic(30*60*1000L).build();
            return jobs.schedule(job)==JobScheduler.RESULT_SUCCESS;
        }catch(RuntimeException problem){return false;}
    }
    static void cancel(Context c){c.getSystemService(JobScheduler.class).cancel(JOB);}
    private volatile boolean stopped;
    @Override public boolean onStartJob(JobParameters params){
        stopped=false;
        new Thread(()->{
            boolean retry=false;
            try{Alarm.repair(this,false);Agenda.refresh(this,false);}catch(Exception e){retry=true;}
            if(!stopped) jobFinished(params,retry);
        },"Reminder recovery").start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters params){stopped=true;return true;}
}
