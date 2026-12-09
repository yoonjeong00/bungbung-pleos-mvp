package com.hipnote.bungbung;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import org.json.JSONObject;
import ai.pleos.playground.vehicle.Vehicle;
import ai.pleos.playground.vehicle.api.Odometer;
import ai.pleos.playground.vehicle.api.model.capability.AccessType;
import ai.pleos.playground.vehicle.listener.DistanceDrivenListener;
import kotlin.Unit;

/** Read-only SDK probe. Never injects mock values or writes vehicle properties. */
final class VehicleDistanceBridge {
 private static final String ITEM = "odometerKm";
 private static final float MAX_KM = 999999f;
 interface Sink { void accept(JSONObject packet); }
 private final Context context;
 private final Sink sink;
 private final Handler main=new Handler(Looper.getMainLooper());
 private Vehicle vehicle;
 private Odometer odometer;
 private DistanceDrivenListener listener;
 private int generation=0,updates=0,valueChanges=0,readSequence=0;
 private boolean supported=false,connected=false,reading=false,capabilityFinished=false;
 private String access="UNKNOWN";
 private Float distance=null,lastObservedDistance=null;
 private long receivedAt=0;
 VehicleDistanceBridge(Context context,Sink sink){this.context=context;this.sink=sink;}
 private void emit(String state,String status,String message,String via){
  try{
   JSONObject p=new JSONObject();
   p.put("item",ITEM);p.put("status",status);
   p.put("source","pleos-sdk");p.put("state",state);p.put("message",message);
   p.put("connected",connected);p.put("supported",supported);p.put("access",access);
   boolean ok="OK".equals(status);
   p.put(ITEM,ok?distance:JSONObject.NULL);p.put("receivedAt",ok?receivedAt:0L);
   p.put("updates",updates);p.put("valueChanges",valueChanges);p.put("via",via);sink.accept(p);
   android.util.Log.i("BungbungVehicle",p.toString());
  }catch(Exception e){android.util.Log.e("BungbungVehicle","Status delivery failed",e);}
 }
 private static boolean permissionDenied(Exception error){
  // SDK 2.3.2 obfuscates its exception type; getMessage returns the enum name.
  return error instanceof SecurityException || "ERROR_SECURITY_PERMISSION".equals(error.getMessage());
 }
 private void fail(String phase,Exception error){
  distance=null;
  boolean denied=permissionDenied(error);
  emit("error",denied?"NO_PERMISSION":"ERROR",
    phase+(denied?" · 누적 거리 읽기 권한 없음":": "+error.getClass().getSimpleName()),"error");
 }
 void start(){
  stop();final int epoch=++generation;updates=0;valueChanges=0;lastObservedDistance=null;receivedAt=0;capabilityFinished=false;access="UNKNOWN";
  emit("connecting","LOADING","차량 서비스 연결 및 누적 거리 지원 조회 중","capability");
  try{
   vehicle=new Vehicle(context);vehicle.initialize();odometer=vehicle.getOdometer();
   check(epoch,0);
  }catch(Exception e){fail("초기화",e);}
 }
 private void check(final int epoch,final int attempt){
  if(epoch!=generation||odometer==null||capabilityFinished)return;
  try{
   odometer.checkCurrentDistanceDrivenCapabilities(config->{main.post(()->{
    if(epoch!=generation||capabilityFinished)return;
    capabilityFinished=true;connected=true;access=config.getAccessType().name();
    supported=config.getAccessType()==AccessType.READ||config.getAccessType()==AccessType.READ_WRITE;
    if(!supported){emit("unsupported","UNSUPPORTED","서비스 응답 확인 · 누적 거리 읽기 미지원","capability");return;}
    emit("waiting","LOADING","서비스 연결 확인 · 누적 거리 읽기 지원","capability");
    listener=new DistanceDrivenListener(){
     public void onDistanceDrivenUpdated(Float value){main.post(()->{if(epoch==generation)sample(value,"listener");});}
     public void onFailed(Exception e){main.post(()->{if(epoch==generation)fail("변경 구독",e);});}
    };
    try{odometer.registerDistanceDriven(listener);}catch(Exception e){fail("구독 등록",e);}
    read(epoch);
    main.postDelayed(new Runnable(){public void run(){if(epoch!=generation)return;read(epoch);main.postDelayed(this,15000);}},15000);
   });return Unit.INSTANCE;},error->{main.post(()->{
    if(epoch!=generation||capabilityFinished)return;
    if(!permissionDenied(error)&&attempt<2){emit("connecting","LOADING","연결 재시도 "+(attempt+1)+"/2","capability");main.postDelayed(()->check(epoch,attempt+1),2000);}
    else {capabilityFinished=true;fail("지원 조회",error);}
   });return Unit.INSTANCE;});
   if(attempt==0)main.postDelayed(()->{if(epoch==generation&&!capabilityFinished)emit("error","ERROR","서비스 응답 없음 · SDK/에뮬레이터 버전과 권한 확인","timeout");},12000);
  }catch(Exception e){capabilityFinished=true;fail("지원 조회",e);}
 }
 private void read(final int epoch){
  if(reading||epoch!=generation||odometer==null||!supported)return;
  reading=true;final int request=++readSequence,listenerUpdates=updates;
  main.postDelayed(()->{if(epoch==generation&&request==readSequence&&reading){reading=false;++readSequence;if(listenerUpdates==updates){distance=null;emit("error","ERROR","거리 조회 응답 시간 초과","timeout");}}},10000);
  try{odometer.getCurrentDistanceDriven(value->{main.post(()->{if(epoch==generation&&request==readSequence&&reading){reading=false;if(listenerUpdates==updates)sample(value,"read");}});return Unit.INSTANCE;},error->{main.post(()->{if(epoch==generation&&request==readSequence&&reading){reading=false;if(listenerUpdates==updates)fail("거리 조회",error);}});return Unit.INSTANCE;});}
  catch(Exception e){reading=false;fail("거리 조회",e);}
 }
 private void sample(Float value,String via){
  if("listener".equals(via))updates++;
  if(value==null||Float.isNaN(value)||Float.isInfinite(value)||value<0||value>MAX_KM){distance=null;emit("unavailable","ERROR","거리 값 미수신 또는 유효하지 않음",via);return;}
  if(lastObservedDistance!=null&&Float.compare(lastObservedDistance,value)!=0)valueChanges++;
  lastObservedDistance=value;distance=value;receivedAt=System.currentTimeMillis();
  emit("live","OK","누적 거리 수신 완료",via);
 }
 void stop(){
  ++generation;main.removeCallbacksAndMessages(null);
  if(odometer!=null&&listener!=null)try{odometer.unregisterDistanceDriven(listener);}catch(Exception ignored){}
  if(vehicle!=null)try{vehicle.release();}catch(Exception ignored){}
  vehicle=null;odometer=null;listener=null;reading=false;supported=false;connected=false;distance=null;
  emit("stopped","LOADING","앱 비활성 · 차량 구독 해제","lifecycle");
 }
}
