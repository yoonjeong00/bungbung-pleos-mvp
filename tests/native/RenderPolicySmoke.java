package com.hipnote.bungbung;

public final class RenderPolicySmoke {
 private static void eq(boolean expected, boolean actual) {
  if(expected!=actual) throw new AssertionError("expected "+expected+" but was "+actual);
 }
 public static void main(String[] args) {
  eq(true, RenderPolicy.useSoftware(true,true,"ranchu","crp_avd","crp_avd_x86_64",null));
  eq(false,RenderPolicy.useSoftware(false,true,"ranchu","crp_avd","crp_avd_x86_64",true));
  eq(false,RenderPolicy.useSoftware(true,false,"ranchu","crp_avd","crp_avd_x86_64",null));
  eq(false,RenderPolicy.useSoftware(true,true,"ranchu","crp_avd","crp_avd_arm64",null));
  eq(false,RenderPolicy.useSoftware(true,true,"ranchu","crp_avd","crp_avd_x86_64",false));
  eq(true, RenderPolicy.useSoftware(true,false,"other","other","other",true));
  eq(false,RenderPolicy.useSoftware(true,true,"other","other","other",null));
  System.out.println("PASS Pleos preview render defaults, debug overrides and release guard");
 }
}
