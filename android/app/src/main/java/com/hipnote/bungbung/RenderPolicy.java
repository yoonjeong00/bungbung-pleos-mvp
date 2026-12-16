package com.hipnote.bungbung;

/** Local review workaround only; never change physical-vehicle or release defaults. */
final class RenderPolicy {
 private RenderPolicy(){}
 static boolean useSoftware(boolean debug, boolean automotive, String hardware,
                            String product, String device, Boolean explicitSetting) {
  if(!debug) return false;
  if(explicitSetting!=null) return explicitSetting;
  return automotive && "ranchu".equals(hardware) && "crp_avd".equals(product)
    && "crp_avd_x86_64".equals(device);
 }
}
