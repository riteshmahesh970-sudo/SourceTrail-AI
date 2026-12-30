package ai.sourcetrail.v8;

import java.net.URLDecoder;
import java.util.Locale;

/** UPI app returns are untrusted hints. Never turn them into an authoritative receipt. */
final class PaymentReply {
    static String parse(String ref,boolean ok,String raw) {
        if(!ok)return "cancelled";
        if(raw==null||raw.length()>4096)return "checking";
        String status=null,reference=null;
        try{
            for(String part:raw.split("&")){
                String[] p=part.split("=",2);
                if(p.length!=2)continue;
                String key=URLDecoder.decode(p[0],"UTF-8").toLowerCase(Locale.ROOT);
                String value=URLDecoder.decode(p[1],"UTF-8");
                if(key.equals("status")){
                    if(status!=null)return "checking";
                    status=value.toUpperCase(Locale.ROOT);
                }else if(key.equals("txnref")||key.equals("tr")){
                    if(reference!=null&&!reference.equals(value))return "checking";
                    reference=value;
                }
            }
        }catch(Exception e){return "checking";}
        if(reference!=null&&!reference.equals(ref))return "checking";
        if("SUCCESS".equals(status)&&ref.equals(reference))return "reported";
        if("FAILURE".equals(status)||"FAILED".equals(status))return "failed";
        return "checking";
    }
}
