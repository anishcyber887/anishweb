package dev.pages.anishcyberlab.control;

import android.app.Activity;
import android.content.*;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioManager;
import android.net.*;
import android.os.*;
import android.text.*;
import android.view.*;
import android.widget.*;
import java.io.*;
import java.net.*;
import java.util.*;
import java.util.concurrent.*;
import javax.net.ssl.HttpsURLConnection;

public final class MainActivity extends Activity {
    private static final int PAPER=0xfff6f7fc,INK=0xff182036,MUTED=0xff526178,ACCENT=0xff344dc4;
    private final Handler ui=new Handler(Looper.getMainLooper());
    private final ExecutorService workers=Executors.newCachedThreadPool(),sender=Executors.newSingleThreadExecutor();
    private volatile int generation;
    private volatile LocalLink link;
    private long until;
    private String target="";
    private SharedPreferences saved;
    private LinearLayout box;
    private TextView status;
    private boolean visible;
    private Runnable backAction;
    private final Runnable expiry=()->{until=0;end();if(visible)unlock();};
    protected void onCreate(Bundle state){
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        saved=getSharedPreferences("devices",MODE_PRIVATE);
        String uri=getIntent().getDataString();
        if("anishlab://control/tv".equals(uri))target="tv";
        if("anishlab://control/phone".equals(uri))target="phone";
    }
    protected void onResume(){super.onResume();visible=true;if(SystemClock.elapsedRealtime()<until)home();else unlock();}
    protected void onPause(){visible=false;end();super.onPause();}
    protected void onDestroy(){ui.removeCallbacksAndMessages(null);workers.shutdownNow();sender.shutdownNow();super.onDestroy();}
    public void onBackPressed(){
        if(until<=SystemClock.elapsedRealtime())finish();
        else if(link!=null)closeSession();
        else if(backAction!=null)backAction.run();
        else finish();
    }
    private void end(){
        generation++;
        LocalLink old=link;link=null;
        if(old!=null)old.close();
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }
    private int dp(int n){return Math.round(getResources().getDisplayMetrics().density*n);}
    private GradientDrawable surface(int color,int r){
        GradientDrawable shape=new GradientDrawable();shape.setCornerRadius(dp(r));shape.setColor(color);return shape;
    }
    private TextView label(String value,int size,int color,boolean bold){
        TextView t=new TextView(this);t.setText(value);t.setTextSize(size);t.setTextColor(color);t.setPadding(0,dp(6),0,dp(6));
        if(bold)t.setTypeface(Typeface.DEFAULT_BOLD);
        box.addView(t);return t;
    }
    private TextView hint(String s){return label(s,16,MUTED,false);}
    private void page(String title,String desc){
        backAction=null;
        ScrollView scroll=new ScrollView(this);scroll.setBackgroundColor(PAPER);scroll.setFitsSystemWindows(true);
        box=new LinearLayout(this);box.setOrientation(LinearLayout.VERTICAL);box.setPadding(dp(22),dp(30),dp(22),dp(36));
        scroll.addView(box);setContentView(scroll);
        label("ANISH  /  CYBERLAB",13,ACCENT,true).setLetterSpacing(.13f);
        label(title,32,INK,true);
        if(!desc.isEmpty())hint(desc);
        status=label("",15,ACCENT,true);
    }
    private EditText field(String title,int type,int max,String value){
        label(title,14,INK,true);
        EditText e=new EditText(this);e.setInputType(type);e.setSingleLine(true);
        e.setTextColor(INK);e.setTextSize(18);e.setText(value);
        e.setFilters(new InputFilter[]{new InputFilter.LengthFilter(max)});
        e.setBackground(surface(Color.WHITE,12));e.setPadding(dp(16),dp(12),dp(16),dp(12));box.addView(e);
        return e;
    }
    private Button button(LinearLayout parent,String name,boolean primary,Runnable click){
        Button b=new Button(this);b.setText(name);b.setAllCaps(false);b.setTextSize(16);
        b.setTextColor(primary?Color.WHITE:INK);b.setBackground(surface(primary?ACCENT:Color.WHITE,15));b.setMinWidth(0);
        b.setPadding(dp(3),0,dp(3),0);
        b.setOnClickListener(v->click.run());boolean row=parent!=box;
        LinearLayout.LayoutParams params=new LinearLayout.LayoutParams(row?0:-1,dp(54),row?1:0);
        params.setMargins(dp(3),dp(6),dp(3),dp(4));parent.addView(b,params);return b;
    }
    private Button action(String name,Runnable click){return button(box,name,true,click);}
    private void closeSession(){if(link!=null&&link.isPhone())phone();else home();}
    private void cancel(){button(box,"Disconnect",false,this::closeSession);}
    private void unlock(){
        page("Unlock Control","Enter the four-digit website PIN. Your connection is checked with Anish CyberLab.");
        EditText pin=field("Control PIN",InputType.TYPE_CLASS_NUMBER|InputType.TYPE_NUMBER_VARIATION_PASSWORD,4,"");
        Button b=action("Unlock",()->{});
        b.setOnClickListener(v->{
            String value=pin.getText().toString();pin.setText("");
            if(!value.matches("[0-9]{4}")){status.setText("Enter four digits.");return;}
            b.setEnabled(false);status.setText("Checking…");
            int g=generation;
            workers.execute(()->{
                int result=0;
                try{
                    HttpsURLConnection c=(HttpsURLConnection)new URL("https://anishcyberlab.pages.dev/api?control=unlock").openConnection();
                    c.setRequestMethod("POST");c.setDoOutput(true);c.setInstanceFollowRedirects(false);
                    c.setConnectTimeout(8000);c.setReadTimeout(10000);
                    c.setRequestProperty("Origin","https://anishcyberlab.pages.dev");c.setRequestProperty("X-Lab","1");
                    c.setRequestProperty("Content-Type","application/json");
                    byte[] data=("{\"pin\":\""+value+"\"}").getBytes("UTF-8");c.setFixedLengthStreamingMode(data.length);
                    try(OutputStream out=c.getOutputStream()){out.write(data);}
                    int raw=c.getResponseCode();
                    result=raw==200&&(c.getHeaderField("Set-Cookie")==null||!c.getHeaderField("Set-Cookie").startsWith("__Host-remote="))?0:raw;
                    c.disconnect();
                }catch(Exception ignored){}
                final int resultCode=result;
                post(g,()->{
                    b.setEnabled(true);
                    if(resultCode!=200){status.setText(resultCode==401?"Incorrect PIN.":resultCode==429?"Wait before trying again.":resultCode==409?"Set the PIN in Admin first.":"Couldn’t reach Control. Check your internet connection.");return;}
                    until=SystemClock.elapsedRealtime()+900000;
                    ui.removeCallbacks(expiry);ui.postDelayed(expiry,900000);
                    String dest=target;target="";
                    if(dest.equals("tv"))tv();else if(dest.equals("phone"))phone();else home();
                });
            });
        });
    }
    private void home(){
        end();
        page("Control","Use devices on the same private Wi-Fi network. Keep this screen open while connected.");
        action("TV Control",this::tv);action("Phone Control",this::phone);
        button(box,"Saved devices",false,()->savedDevices(this::home));
        button(box,"Lock",false,expiry);
    }
    private void post(int g,Runnable task){
        ui.post(()->{if(visible&&generation==g&&!isFinishing())task.run();});
    }
    private interface Task{void run()throws Exception;}
    private void work(ExecutorService pool,int g,Task task){
        pool.execute(()->{
            try{if(generation==g)task.run();}
            catch(Exception e){
                final String why=e instanceof SocketTimeoutException?"Connection timed out. Check Wi-Fi and try again.":
                    e instanceof javax.net.ssl.SSLException?"Couldn’t verify the connection. Check the device and pair again.":
                    e instanceof ConnectException?"Connection refused. Check the address and pairing mode.":
                    e.getClass()==IOException.class&&e.getMessage()!=null?e.getMessage():"The connection ended.";
                post(g,()->{closeSession();status.setText(why);});
            }
        });
    }
    private int begin(LocalLink connection){
        end();link=connection;getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        page("Connecting","Keep this screen open.");cancel();return generation;
    }
    private void tv(){tv(saved.getString("lastTV",""));}
    private void tv(String address){
        end();page("TV Control","Use a compatible Android TV with Remote Service. Choose Pair for a new TV and read its six-character code.");
        backAction=this::home;
        button(box,"Saved devices",false,()->savedDevices(this::tv));
        if(saved.getString("tv."+address,null)!=null)label(nameOf("tv."+address),20,INK,true);
        EditText host=field("TV IP address",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_URI,15,address);
        EditText port=field("Remote port",InputType.TYPE_CLASS_NUMBER,5,"6466");
        action("Connect",()->startTv(host.getText().toString(),port.getText().toString(),false));
        button(box,"Pair with TV",false,()->startTv(host.getText().toString(),port.getText().toString(),true));
        hint("Pairing uses port 6467. Developer options can stay off.");button(box,"Back",false,this::home);
    }
    private void startTv(String host,String port,boolean pair){
        if(!"6466".equals(port)){status.setText("Android TV Remote Service uses port 6466.");return;}
        String key="tv."+host,pin=saved.getString(key,null);
        if(!pair&&pin==null){status.setText("Pair this TV first.");return;}
        LocalLink conn=new LocalLink(true);int g=begin(conn);
        work(workers,g,()->{
            if(pair){
                conn.connect(host,6467,null);conn.startTVPair();
                ArrayBlockingQueue<String> answer=new ArrayBlockingQueue<>(1);
                post(g,()->{
                    page("Pair TV","Only enter the code displayed on your own TV.");
                    EditText code=field("Six-character code",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS|InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD,6,"");
                    action("Confirm pairing",()->{
                        String s=code.getText().toString();code.setText("");
                        if(!s.matches("[A-Fa-f0-9]{6}")){status.setText("Use six digits or letters A–F.");return;}
                        answer.offer(s);status.setText("Pairing…");
                    });cancel();
                });
                String s=answer.poll(90,TimeUnit.SECONDS);if(g!=generation)return;
                if(s==null)throw new IOException("Pairing expired.");
                String id=conn.pair(s);conn.close();
                if(g!=generation)return;
                SharedPreferences.Editor change=saved.edit().putString(key,id).putString("lastTV",host);
                if(!id.equals(pin))change.remove(NAME+key);
                change.apply();
                post(g,()->startTv(host,port,false));
            }else{
                conn.connect(host,6466,pin);
                conn.television(()->post(g,()->{
                    page("TV remote",nameOf(key)+"   ·   Connected");
                    keys(conn,true,new String[]{"Back","↑","Home"},new int[]{4,19,3});
                    keys(conn,true,new String[]{"←","OK","→"},new int[]{21,23,22});
                    keys(conn,true,new String[]{"Vol −","↓","Vol +"},new int[]{25,20,24});
                    media(conn,true);
                    keys(conn,true,new String[]{"Mute","Power"},new int[]{164,26});
                    cancel();
                }));
            }
        });
    }
    private void media(LocalLink c,boolean tv){
        keys(c,tv,new String[]{"Previous","Play / Pause","Next"},new int[]{88,85,87});
    }
    private void keys(LocalLink c,boolean tv,String[] names,int[] ids){
        LinearLayout row=new LinearLayout(this);box.addView(row);
        for(int i=0;i<names.length;i++){
            int k=ids[i];int g=generation;
            button(row,names[i],k==23||k==85,()->work(sender,g,()->{
                if(tv)c.tvButton(k);else c.send("K"+k);
            }));
        }
    }
    // Names are local labels. Only a successful pairing can add a trusted
    // identity. Sending and receiving are separate permissions for each phone.
    private static final String REMOTE_ID="paired.remote",CONTROLLER_ID="paired.controller";
    private static final String TX="sendTo.",RX="receiveFrom.",PHONE="phone.",NAME="nickname.";
    private String nameOf(String key){
        String fallback=key.startsWith("tv.")?"TV "+key.substring(3):"Phone "+key.substring(PHONE.length(),PHONE.length()+6);
        return saved.getString(NAME+key,fallback);
    }
    private List<String> deviceKeys(){
        Set<String> keys=new HashSet<>();
        for(String k:saved.getAll().keySet()){
            if(k.startsWith("tv."))keys.add(k);
            else if(k.startsWith(TX)||k.startsWith(RX)){
                String id=k.substring(k.indexOf('.')+1);
                if(id.matches("[0-9A-F]{64}"))keys.add(PHONE+id);
            }
        }
        List<String> result=new ArrayList<>(keys);
        Collections.sort(result,(a,b)->nameOf(a).compareToIgnoreCase(nameOf(b)));
        return result;
    }
    private void savedDevices(Runnable back){
        end();
        List<String> devices=deviceKeys();
        page("Saved devices",devices.isEmpty()?"Pair a phone or TV to see it here.":"Choose a device or give it a name. Names stay on this phone.");
        backAction=back;
        for(String key:devices){
            boolean isTv=key.startsWith("tv.");
            String id=key.substring(key.indexOf('.')+1);
            String to=isTv?null:saved.getString(TX+id,null);
            String from=isTv?null:saved.getString(RX+id,null);
            String role=isTv?"Android TV":to==null?"Controller":from==null?"Phone":"Phone and controller";
            label(nameOf(key),21,INK,true);
            hint(role+"  ·  "+(isTv?id:to!=null?to:from));
            if(isTv)action("Open TV Control",()->tv(id));
            if(to!=null)action("Reconnect",()->{
                saved.edit().putString(REMOTE_ID,id).putString("lastPhone",to).apply();
                phone(id,false);
            });
            if(from!=null)action("Receive",()->{
                saved.edit().putString(CONTROLLER_ID,id).apply();
                startPhone(true,"",0,id,null);
            });
            LinearLayout row=new LinearLayout(this);box.addView(row);
            button(row,"Rename",false,()->renameDevice(key,back));
            button(row,"Forget",false,()->forgetDevice(key,back));
        }
        button(box,"Pair a phone",false,()->phone(null,false));
        button(box,"Pair a TV",false,()->tv(""));
        button(box,"Back",false,back);
    }
    private void renameDevice(String key,Runnable back){
        String old=nameOf(key);
        page("Rename device","Choose a name that makes this device easy to recognize.");
        backAction=()->savedDevices(back);
        EditText name=field("Device name",InputType.TYPE_CLASS_TEXT,32,old);
        action("Save name",()->{
            String next=name.getText().toString().replaceAll("[\\p{Cc}\\p{Zl}\\p{Zp}\\u202A-\\u202E\\u2066-\\u2069]","").trim();
            if(next.isEmpty()||next.matches("[\\p{Z}\\p{Cf}]*")){
                status.setText("Enter a device name.");return;
            }
            for(String other:deviceKeys())if(!other.equals(key)&&nameOf(other).equalsIgnoreCase(next)){
                status.setText("Another device has this name. Choose a different name.");return;
            }
            saved.edit().putString(NAME+key,next).apply();
            savedDevices(back);
            status.setText("Saved as "+next+".");
        });
        button(box,"Cancel",false,backAction);
    }
    private void forgetDevice(String key,Runnable back){
        page("Forget device?","Remove "+nameOf(key)+" from this phone? You’ll need to pair again before reconnecting.");
        backAction=()->savedDevices(back);
        action("Forget device",()->{
            SharedPreferences.Editor change=saved.edit().remove(NAME+key);
            if(key.startsWith("tv.")){
                change.remove(key);
                if(key.equals("tv."+saved.getString("lastTV","")))change.remove("lastTV");
            }else{
                String id=key.substring(PHONE.length());
                change.remove(TX+id).remove(RX+id);
                if(id.equals(saved.getString(REMOTE_ID,null)))change.remove(REMOTE_ID).remove("lastPhone");
                if(id.equals(saved.getString(CONTROLLER_ID,null)))change.remove(CONTROLLER_ID);
            }
            change.apply();savedDevices(back);
        });
        button(box,"Cancel",false,backAction);
    }
    private void phone(){phone(saved.getString(REMOTE_ID,null),false);}
    private void phone(String peer,boolean editAddress){
        end();
        String controller=saved.getString(CONTROLLER_ID,null);
        String previous=peer==null?null:saved.getString(TX+peer,null);
        boolean reconnect=previous!=null;
        boolean hasDefault=saved.getString(REMOTE_ID,null)!=null;
        String address=reconnect?previous:hasDefault?"":saved.getString("lastPhone","");
        page("Phone Control","Open Anish Control on both phones on the same Wi-Fi.");
        backAction=editAddress?()->phone(peer,false):!reconnect&&hasDefault?this::phone:this::home;
        button(box,"Saved devices",false,()->savedDevices(this::phone));
        button(box,controller==null?"Receive on this phone":"Receive from saved controller",false,
            ()->startPhone(true,"",0,controller,null));
        if(controller!=null){
            hint("Controller  ·  "+nameOf(PHONE+controller));
            button(box,"Pair a new controller",false,()->startPhone(true,"",0,null,null));
        }
        label(reconnect?nameOf(PHONE+peer):"Pair a phone",22,INK,true);
        if(reconnect)hint(address+"  ·  Enter the current port shown in Receive.");
        else hint("Tap Receive on the other phone. Use its app code. Android Wireless debugging codes won’t work here.");
        EditText host=reconnect&&!editAddress?null:field("Wi-Fi IP address",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_URI,15,address);
        EditText port=field(reconnect?"Current port":"Port",InputType.TYPE_CLASS_NUMBER,5,"");
        EditText code=reconnect?null:field("6-digit app pairing code",InputType.TYPE_CLASS_NUMBER|InputType.TYPE_NUMBER_VARIATION_PASSWORD,6,"");
        if(code!=null){
            code.setSaveEnabled(false);
            code.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        }
        action(reconnect?"Reconnect":"Pair and connect",()->{
            String ip=host==null?address:host.getText().toString().trim();
            String p=port.getText().toString().trim();
            String digits=code==null?null:code.getText().toString();
            try{LocalLink.lan(ip);}catch(Exception error){status.setText("Enter the private Wi-Fi address shown in Receive.");return;}
            if(!p.matches("[0-9]{4,5}")||Integer.parseInt(p)<1024||Integer.parseInt(p)>65535){
                status.setText("Enter the port shown in Receive.");return;
            }
            if(code!=null){
                if(!digits.matches("[0-9]{6}")){status.setText("Enter the six digits shown by Anish Control.");return;}
                code.setText("");
            }
            startPhone(false,ip,Integer.parseInt(p),reconnect?peer:null,digits);
        });
        if(reconnect){
            if(!editAddress)button(box,"Change IP address",false,()->phone(peer,true));
            button(box,"Pair another phone",false,()->phone(null,false));
        }
        hint("Only media, volume and notes are shared. Both phones must stay in the app.");
        button(box,"Back",false,backAction);
    }
    private InetAddress wifi()throws Exception{
        ConnectivityManager cm=(ConnectivityManager)getSystemService(CONNECTIVITY_SERVICE);
        Network net=cm.getActiveNetwork();
        NetworkCapabilities cap=cm.getNetworkCapabilities(net);LinkProperties lp=cm.getLinkProperties(net);
        if(cap!=null&&cap.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)&&lp!=null){
            for(LinkAddress a:lp.getLinkAddresses())if(a.getAddress() instanceof Inet4Address&&a.getAddress().isSiteLocalAddress())return a.getAddress();
        }
        throw new IOException("Connect to Wi-Fi with a private IPv4 address first.");
    }
    private void startPhone(boolean receive,String host,int port,String savedId,String entered){
        LocalLink c=new LocalLink(false);int g=begin(c);
        work(workers,g,()->{
            InetAddress addr=wifi();
            boolean paired=savedId!=null;
            String digits=receive&&!paired?LocalLink.pairingCode():entered;
            if(receive){
                int n=c.listen(addr,savedId);
                post(g,()->{
                    page(paired?"Receive from "+nameOf(PHONE+savedId):"Pair a controller",
                        paired?"Enter this port on the saved controller within 90 seconds. Update the IP there if it changed.":
                        "Enter these details in Anish Control on the other phone within 90 seconds.");
                    hint("Wi-Fi IP address");label(addr.getHostAddress(),25,INK,true);
                    hint(paired?"Current port":"Port");label(String.valueOf(n),28,ACCENT,true);
                    if(!paired){
                        hint("One-time pairing code");label(digits,36,INK,true);
                        hint("Use this code once. Only share it with the person you want to pair with.");
                    }
                    cancel();
                });
                c.accept();
            }else c.connect(host,port,savedId);
            String check=c.beginPhone(receive,savedId);
            if(paired&&!receive){
                post(g,()->{page("Reconnect","Waiting for approval on "+nameOf(PHONE+savedId)+"…");cancel();});
            }else{
                CountDownLatch yes=new CountDownLatch(1);
                post(g,()->{
                    if(paired)page("Allow reconnect?",nameOf(PHONE+savedId)+" wants to change volume, control playback and show notes in this app.");
                    else{
                        page("Compare both screens","Only approve if this check matches on both phones. This allows media, volume and notes in this app.");
                        label(check,34,INK,true).setGravity(Gravity.CENTER);
                    }
                    Button b=action(paired?"Allow this session":"Matches · Approve",()->{});
                    b.setOnClickListener(v->{b.setEnabled(false);status.setText("Waiting for the other phone…");yes.countDown();});
                    button(box,"Decline",false,()->{end();yes.countDown();phone();});
                });
                if(!yes.await(60,TimeUnit.SECONDS))throw new IOException("Approval expired.");
            }
            if(generation!=g)return;
            String id=c.approvePhone(receive,paired,digits);
            String address=c.peerAddress();
            if(generation!=g)return;
            post(g,()->{
                SharedPreferences.Editor change=saved.edit().putString(receive?CONTROLLER_ID:REMOTE_ID,id);
                change.putString((receive?RX:TX)+id,address);
                if(!receive)change.putString("lastPhone",address);
                change.apply();
                page(receive?"Receiving":"Phone remote",nameOf(PHONE+id)+"   ·   Connected. Leave this screen to disconnect.");
                if(!paired)hint("Paired. You can rename this phone in Saved devices after disconnecting.");
                if(receive){
                    hint("The other phone can change media volume, control playback and send a note here.");
                    status.setText("Waiting for a note");status.setTextSize(26);status.setGravity(Gravity.CENTER);
                }else{
                    media(c,false);keys(c,false,new String[]{"Vol −","Vol +"},new int[]{25,24});
                    EditText note=field("Note on the other screen",InputType.TYPE_CLASS_TEXT,150,"");
                    action("Show note",()->{
                        String value=note.getText().toString().trim();
                        if(!value.isEmpty())work(sender,g,()->c.send("N"+value));
                        note.setText("");
                    });
                }
                cancel();hint("The connection closes after 90 seconds without an action.");
            });
            long last=0;
            while(generation==g){
                String message=c.receive();
                if(generation!=g)return;
                if(!receive){if(!"OK".equals(message))throw new IOException("Disconnected.");continue;}
                long t=SystemClock.elapsedRealtime();
                if(t-last<120)continue;last=t;
                if(message.startsWith("N")&&message.length()<=151){
                    String note=message.substring(1);post(g,()->status.setText(note));
                }else if(Arrays.asList("K24","K25","K85","K87","K88").contains(message)){
                    int k=Integer.parseInt(message.substring(1));post(g,()->applyMedia(k));
                }else throw new IOException("Unknown request. Disconnected.");
                c.send("OK");
            }
        });
    }
    private void applyMedia(int k){
        AudioManager audio=(AudioManager)getSystemService(AUDIO_SERVICE);
        try{
            if(k==24||k==25)audio.adjustStreamVolume(AudioManager.STREAM_MUSIC,k==24?AudioManager.ADJUST_RAISE:AudioManager.ADJUST_LOWER,AudioManager.FLAG_SHOW_UI);
            else{audio.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN,k));audio.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_UP,k));}
        }catch(SecurityException e){status.setText("Media control is unavailable on this phone.");}
    }
}
