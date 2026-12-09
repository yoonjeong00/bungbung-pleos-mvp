import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {bridgePatch} from '../../dist/js/vehicle.js';
import {distanceStatus} from '../../dist/js/sdk-distance.js';

const scripts = readFileSync(0, 'utf8').trim().split('\n');
assert.equal(scripts.length, 5);
const page = 'https://appassets.androidplatform.net/assets/index.html?android=1';
const trace = [];
const window = {dispatchEvent(event) {
  trace.push([event.type, event.detail, Object.keys(window.__bungbungVehicleItems)]);
}};
const context = vm.createContext({window, location: {href: 'https://example.invalid/'}, CustomEvent:
  class { constructor(type, {detail}) {Object.assign(this,{type,detail});} }});
vm.runInContext(scripts[0], context);
assert.equal(trace.length, 0);
context.location.href = page;
vm.runInContext(scripts[0], context);
assert.equal(trace.length, 2);
for (const [event,,keys] of trace) {
  assert.equal(event,'bungbung-vehicle');
  assert.deepEqual(Array.from(keys).sort(),['odometerKm','uxRestricted']);
}
assert.equal(trace[0][1].odometerKm,2.5);
assert.equal(trace[1][1].uxRestricted,false);
assert.equal(window.__bungbungVehicle.odometerKm,2.5);
assert.equal(distanceStatus(window.__bungbungVehicle,1003).state,'live');
vm.runInContext(scripts[1], context);
assert.equal(trace.length,3);
assert.equal(trace[2][1].item,'uxRestricted');
assert.equal(window.__bungbungVehicleItems.uxRestricted.uxRestricted,null);
assert.equal(window.__bungbungVehicleItems.uxRestricted.status,'LOADING');
assert.equal(window.__bungbungVehicle.odometerKm,2.5);
const cached=window.__bungbungVehicleItems;
delete window.__bungbungVehicleItems;
delete window.__bungbungVehicle;
vm.runInContext(scripts[2],context);
assert.equal(window.__bungbungVehicleItems.uxRestricted.state,'stopped');
assert.equal(window.__bungbungVehicleItems.odometerKm.odometerKm,cached.odometerKm.odometerKm);
console.log('PASS native packet store to JS: latest per item, full pre-event snapshot, reload, legacy ODO, stopped null, exact page guard');

const beforeQa=trace.length;
vm.runInContext(scripts[3],context);
assert.equal(trace.length,beforeQa,'QA packet cannot run on default URL');
context.location.href=page+'&qa=1';
vm.runInContext(scripts[0],context);
assert.equal(trace.length,beforeQa,'default packet cannot run on QA URL');
vm.runInContext(scripts[3],context);
assert.equal(trace.length,beforeQa+2);
assert.equal(window.__bungbungVehicle.item,'odometerKm');
assert.equal(window.__bungbungVehicle.status,'OK');
assert.equal(bridgePatch(window.__bungbungVehicle).patch.odometerKm,0,'valid zero survives new format');
assert.equal(distanceStatus(window.__bungbungVehicle,1005).state,'live');
vm.runInContext(scripts[4],context);
assert.equal(trace.length,beforeQa+3);
assert.equal(trace.at(-1)[1].item,'odometerKm');
assert.equal(bridgePatch(window.__bungbungVehicle).patch.dataStatus.odometerKm,'NO_PERMISSION');
assert.equal(window.__bungbungVehicle.odometerKm,null);
assert.equal(window.__bungbungVehicle.receivedAt,0);
assert.equal(window.__bungbungVehicleItems.uxRestricted.uxRestricted,null);
console.log('PASS new explicit ODO packet, zero, permission loss, and separate exact QA URL');
