"""Compile the checked-in PR #27 JSON into a synchronous, offline WebView module."""
from pathlib import Path
import json
root=Path(__file__).resolve().parents[1]
rigdir=root/'dist/hmi-assets/toto/rigs'
data={}
for stage in ('baby','kid','teen','adult'):
    for pose in ('base','happy','hungry','worry','full','sleepy'):
        rig=json.loads((rigdir/f'{stage}_{pose}.json').read_text())
        assert (rig['stage'],rig['pose'])==(stage,pose)
        data[f'{stage}_{pose}']=rig
target=root/'dist/js/toto-rigs-data.js'
target.write_text('// Generated from PR #27 rig JSON by scripts/generate-toto-rigs.py; do not hand edit.\nexport const TOTO_RIGS='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf-8')
