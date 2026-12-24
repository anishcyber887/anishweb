package dev.pages.anishcyberlab.control;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import java.io.*;
import java.net.*;
import java.security.*;
import java.security.cert.*;
import java.security.interfaces.RSAPublicKey;
import java.util.*;
import javax.net.ssl.*;
import javax.security.auth.x500.X500Principal;

// Local-only transport. Phones verify a fresh pairing in person and pin
// both certificates for later sessions. Android TV uses its own protocol.
final class LocalLink implements Closeable {
    private volatile SSLSocket socket;
    private volatile SSLServerSocket listener;
    private volatile boolean stopped;
    private final boolean tv;
    private X509Certificate identity, peer;
    private InputStream in;
    private OutputStream out;
    LocalLink(boolean isTV){tv=isTV;}
    boolean isPhone(){return !tv;}
    String peerAddress(){return socket.getInetAddress().getHostAddress();}
    static InetAddress lan(String text)throws Exception{
        String[] parts=text.split("\\.",-1);
        if(parts.length!=4)throw new IOException("Use a private Wi-Fi IPv4 address.");
        byte[] bytes=new byte[4];
        for(int i=0;i<4;i++){
            if(!parts[i].matches("[0-9]{1,3}")||Integer.parseInt(parts[i])>255)throw new IOException("Check the IPv4 address.");
            bytes[i]=(byte)Integer.parseInt(parts[i]);
        }
        InetAddress addr=InetAddress.getByAddress(bytes);
        if(!addr.isSiteLocalAddress())throw new IOException("Only local Wi-Fi addresses are supported.");
        return addr;
    }
    private static synchronized KeyStore keys(String alias)throws Exception{
        KeyStore store=KeyStore.getInstance("AndroidKeyStore");store.load(null);
        if(!store.containsAlias(alias)){
            KeyPairGenerator gen=KeyPairGenerator.getInstance("RSA","AndroidKeyStore");
            gen.initialize(new KeyGenParameterSpec.Builder(alias,KeyProperties.PURPOSE_SIGN|KeyProperties.PURPOSE_VERIFY)
                .setKeySize(2048).setCertificateSubject(new X500Principal("CN=Anish Control"))
                .setDigests("SHA-256","SHA-384","SHA-512")
                .setSignaturePaddings(KeyProperties.SIGNATURE_PADDING_RSA_PKCS1,KeyProperties.SIGNATURE_PADDING_RSA_PSS).build());
            gen.generateKeyPair();
        }
        return store;
    }
    private SSLContext context(final String pinned)throws Exception{
        final String alias=tv?"tv-pairing-v1":"phone-link-v1";
        final KeyStore store=keys(alias);
        identity=(X509Certificate)store.getCertificate(alias);
        final PrivateKey privateKey=(PrivateKey)store.getKey(alias,null);
        X509ExtendedKeyManager km=new X509ExtendedKeyManager(){
            public String[] getClientAliases(String type,Principal[] list){return "RSA".equals(type)?new String[]{alias}:null;}
            public String chooseClientAlias(String[] types,Principal[] list,Socket s){return alias;}
            public String[] getServerAliases(String type,Principal[] list){return getClientAliases(type,list);}
            public String chooseServerAlias(String type,Principal[] list,Socket s){return "RSA".equals(type)?alias:null;}
            public X509Certificate[] getCertificateChain(String a){return new X509Certificate[]{identity};}
            public PrivateKey getPrivateKey(String a){return privateKey;}
        };
        // Android TV and local phone peers use self-signed identities. Trust is
        // established via the physical TV code or mutual visual verification.
        X509TrustManager verify=new X509TrustManager(){
            private void inspect(X509Certificate[] chain)throws CertificateException{
                if(chain==null||chain.length==0||!(chain[0].getPublicKey() instanceof RSAPublicKey))
                    throw new CertificateException("Unsupported peer");
                try{
                    if(pinned!=null&&!fingerprint(chain[0]).equals(pinned))throw new CertificateException("Identity changed");
                }catch(GeneralSecurityException e){throw new CertificateException(e);}
            }
            public void checkClientTrusted(X509Certificate[] chain,String auth)throws CertificateException{inspect(chain);}
            public void checkServerTrusted(X509Certificate[] chain,String auth)throws CertificateException{inspect(chain);}
            public X509Certificate[] getAcceptedIssuers(){return new X509Certificate[0];}
        };
        SSLContext ctx=SSLContext.getInstance("TLS");ctx.init(new KeyManager[]{km},new TrustManager[]{verify},null);return ctx;
    }
    private static String fingerprint(X509Certificate cert)throws GeneralSecurityException{
        byte[] hash=MessageDigest.getInstance("SHA-256").digest(cert.getEncoded());
        StringBuilder s=new StringBuilder();for(byte b:hash)s.append(String.format(Locale.US,"%02X",b&255));return s.toString();
    }
    private void check()throws IOException{if(stopped){close();throw new IOException("Disconnected.");}}
    private void ready()throws Exception{
        check();socket.setSoTimeout(15000);socket.setTcpNoDelay(true);
        socket.setEnabledProtocols(new String[]{"TLSv1.2"});
        socket.startHandshake();check();
        peer=(X509Certificate)socket.getSession().getPeerCertificates()[0];
        in=socket.getInputStream();out=socket.getOutputStream();
    }
    void connect(String host,int port,String pinned)throws Exception{
        InetAddress remote=lan(host);
        if(tv&&port!=6467&&(pinned==null||pinned.isEmpty()))throw new IOException("Pair the TV first.");
        socket=(SSLSocket)context(pinned).getSocketFactory().createSocket();
        check();socket.connect(new InetSocketAddress(remote,port),6000);ready();
    }
    int listen(InetAddress wifi,String pinned)throws Exception{
        if(tv||!wifi.isSiteLocalAddress())throw new IOException("Join Wi-Fi first.");
        listener=(SSLServerSocket)context(pinned).getServerSocketFactory().createServerSocket(0,1,wifi);
        check();listener.setNeedClientAuth(true);listener.setSoTimeout(90000);return listener.getLocalPort();
    }
    void accept()throws Exception{
        socket=(SSLSocket)listener.accept();listener.close();
        if(!socket.getInetAddress().isSiteLocalAddress())throw new IOException("Private Wi-Fi only.");
        ready();
    }
    static String pairingCode(){
        return String.format(Locale.US,"%06d",new SecureRandom().nextInt(1000000));
    }
    String beginPhone(boolean receiver,String savedId)throws Exception{
        if(tv)throw new IOException("Open Phone Control first.");
        boolean paired=savedId!=null;
        if(paired&&!fingerprint(peer).equals(savedId))throw new IOException("Saved phone changed. Pair again.");
        String mode=paired?"RETURN":"PAIR";
        send("Anish/2 "+mode+(receiver?" RX":" TX"));
        String other=receive();
        if(!other.equals("Anish/2 "+mode+(receiver?" TX":" RX")))
            throw new IOException("Use the latest app and the same pairing mode on both phones.");
        return paired?null:code(receiver);
    }
    private String code(boolean receiver)throws Exception{
        // A fresh confirmation for each connection, bound to the two identities.
        byte[] mine=new byte[32];new SecureRandom().nextBytes(mine);
        MessageDigest d=MessageDigest.getInstance("SHA-256");
        byte[] commitment=d.digest(mine);out.write(commitment);out.flush();
        byte[] theirCommit=TvWire.take(in,32);out.write(mine);out.flush();
        byte[] theirs=TvWire.take(in,32);
        if(!MessageDigest.isEqual(theirCommit,d.digest(theirs)))throw new IOException("Connection changed.");
        d.update((receiver?identity:peer).getEncoded());d.update((receiver?peer:identity).getEncoded());
        d.update(receiver?mine:theirs);d.update(receiver?theirs:mine);
        byte[] value=d.digest();
        return String.format(Locale.US,"%02X%02X %02X%02X",value[0]&255,value[1]&255,value[2]&255,value[3]&255);
    }
    String approvePhone(boolean receiver,boolean paired,String digits)throws Exception{
        if(tv||(!paired&&(digits==null||!digits.matches("[0-9]{6}"))))
            throw new IOException("Check the six-digit app code.");
        socket.setSoTimeout(65000);out.write(1);out.flush();
        if(in.read()!=1)throw new IOException("Session declined.");
        // Only exchange the one-time app code inside the verified TLS session,
        // after both people have confirmed the matching security check.
        if(!paired){
            socket.setSoTimeout(10000);
            boolean match;
            if(receiver){
                match=MessageDigest.isEqual(digits.getBytes("US-ASCII"),TvWire.take(in,6));
                out.write(match?1:0);out.flush();
            }else{
                out.write(digits.getBytes("US-ASCII"));out.flush();
                match=in.read()==1;
            }
            if(!match)throw new IOException("Pairing code didn’t match. Start Receive again for a new code.");
        }
        socket.setSoTimeout(90000);
        return fingerprint(peer);
    }
    void startTVPair()throws Exception{TvWire.startPair(in,out);}
    String pair(String code)throws Exception{
        TvWire.finishPair(in,out,(RSAPublicKey)identity.getPublicKey(),(RSAPublicKey)peer.getPublicKey(),code);
        return fingerprint(peer);
    }
    void television(Runnable connected)throws Exception{
        int caps=0;boolean open=false;
        while(!stopped){
            Map<Integer,Object> frame=TvWire.read(in);
            caps=TvWire.configure(frame,out,caps);
            if(!open&&caps!=0&&(frame.containsKey(2)||frame.containsKey(40))){
                open=true;socket.setSoTimeout(65000);connected.run();
            }
        }
    }
    void tvButton(int key)throws Exception{check();TvWire.write(out,TvWire.button(key));}
    void send(String message)throws Exception{
        check();byte[] b=message.getBytes("UTF-8");
        if(b.length>640)throw new IOException("Shorten the note.");
        TvWire.write(out,b);
    }
    String receive()throws Exception{
        int len=TvWire.number(in);if(len<1||len>640)throw new IOException("Invalid note.");
        return new String(TvWire.take(in,len),"UTF-8");
    }
    public void close(){
        stopped=true;
        try{if(listener!=null)listener.close();}catch(IOException ignored){}
        try{if(socket!=null)socket.close();}catch(IOException ignored){}
    }
}
