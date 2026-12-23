package dev.pages.anishcyberlab.control;

import java.io.*;
import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.interfaces.RSAPublicKey;
import java.util.*;

// The Android TV Remote Service v2 uses length-delimited protobuf messages.
// Only navigation, volume, playback, power and ping are negotiated.
final class TvWire {
    private static final int MAX=65536;
    static final int CAPS=1|2|32|64;
    static void var(OutputStream out,int value) throws IOException {
        do {
            int low=value&127;
            value>>>=7;
            out.write(low | (value==0?0:128));
        } while(value!=0);
    }
    static int number(InputStream in) throws IOException {
        int v=0;
        for(int i=0;i<5;i++){
            int b=in.read();
            if(b<0)throw new EOFException();
            if(i==4&&b>15)throw new IOException("Invalid message");
            v|=(b&127)<<(i*7);
            if(b<128)return v;
        }
        throw new IOException("Invalid message");
    }
    static byte[] msg(Object... fields) throws IOException {
        ByteArrayOutputStream bytes=new ByteArrayOutputStream();
        for(int i=0;i<fields.length;i+=2){
            int tag=((Integer)fields[i])<<3;
            Object value=fields[i+1];
            if(value instanceof Integer){
                var(bytes,tag);var(bytes,(Integer)value);
            }else{
                byte[] buf=value instanceof String?((String)value).getBytes(StandardCharsets.UTF_8):(byte[])value;
                var(bytes,tag|2);var(bytes,buf.length);bytes.write(buf);
            }
        }
        return bytes.toByteArray();
    }
    static byte[] take(InputStream in,int n)throws IOException{
        if(n<0||n>MAX)throw new IOException("Invalid frame size");
        byte[] data=new byte[n];new DataInputStream(in).readFully(data);return data;
    }
    static Map<Integer,Object> parse(byte[] data)throws IOException{
        ByteArrayInputStream in=new ByteArrayInputStream(data);
        Map<Integer,Object> parts=new HashMap<>();
        while(in.available()>0){
            int key=number(in),wire=key&7,id=key>>>3;
            if(id==0)throw new IOException("Invalid field");
            switch(wire){
                case 0:parts.put(id,number(in));break;
                case 1:take(in,8);break;
                case 2:int n=number(in);if(n>in.available())throw new EOFException();parts.put(id,take(in,n));break;
                case 5:take(in,4);break;
                default:throw new IOException("Unsupported frame");
            }
        }
        return parts;
    }
    static Map<Integer,Object> read(InputStream in)throws IOException{return parse(take(in,number(in)));}
    static void write(OutputStream out,byte[] msg)throws IOException{
        synchronized(out){var(out,msg.length);out.write(msg);out.flush();}
    }
    static void exchange(InputStream in,OutputStream out,int tag,byte[] value,int expected)throws IOException{
        write(out,msg(1,2,2,200,tag,value));
        Map<Integer,Object> reply=read(in);
        if(!Integer.valueOf(200).equals(reply.get(2))||!reply.containsKey(expected))
            throw new IOException("TV declined pairing. Try again with a new code.");
    }
    static void startPair(InputStream in,OutputStream out)throws IOException{
        exchange(in,out,10,msg(1,"atvremote",2,"Anish Control"),11);
        byte[] hexCode=msg(1,3,2,6);
        exchange(in,out,20,msg(1,hexCode,3,1),20);
        exchange(in,out,30,msg(1,hexCode,2,1),31);
    }
    static void keyPart(MessageDigest d,BigInteger number){
        byte[] bytes=number.toByteArray();
        int offset=bytes[0]==0?1:0;
        d.update(bytes,offset,bytes.length-offset);
    }
    static void finishPair(InputStream in,OutputStream out,RSAPublicKey client,RSAPublicKey tv,String code)throws Exception{
        if(!code.matches("[A-Fa-f0-9]{6}"))throw new IOException("Use all six characters from the TV.");
        MessageDigest d=MessageDigest.getInstance("SHA-256");
        for(RSAPublicKey k:new RSAPublicKey[]{client,tv}){
            keyPart(d,k.getModulus());keyPart(d,k.getPublicExponent());
        }
        d.update((byte)Integer.parseInt(code.substring(2,4),16));
        d.update((byte)Integer.parseInt(code.substring(4),16));
        byte[] proof=d.digest();
        if((proof[0]&255)!=Integer.parseInt(code.substring(0,2),16))throw new IOException("Check the TV code and try pairing again.");
        exchange(in,out,40,msg(1,proof),41);
    }
    static int configure(Map<Integer,Object> frame,OutputStream out,int caps)throws IOException{
        if(frame.containsKey(3))throw new IOException("TV declined the remote.");
        if(frame.containsKey(1)){
            int supported=(Integer)parse((byte[])frame.get(1)).getOrDefault(1,0);
            caps=CAPS&supported;
            if((caps&2)==0)throw new IOException("TV does not offer key controls.");
            byte[] info=msg(1,"Phone",2,"Anish CyberLab",3,1,4,"1",5,"dev.pages.anishcyberlab.control",6,"1.0");
            write(out,msg(1,msg(1,caps,2,info)));
        }
        if(frame.containsKey(2))write(out,msg(2,msg(1,caps)));
        if(frame.containsKey(8)){
            Object value=parse((byte[])frame.get(8)).getOrDefault(1,0);
            write(out,msg(9,msg(1,value)));
        }
        return caps;
    }
    static byte[] button(int key)throws IOException{
        switch(key){
            case 3:case 4:case 19:case 20:case 21:case 22:case 23:case 24:case 25:
            case 26:case 85:case 87:case 88:case 164:return msg(10,msg(1,key,2,3));
            default:throw new IOException("Unknown TV key");
        }
    }
}
