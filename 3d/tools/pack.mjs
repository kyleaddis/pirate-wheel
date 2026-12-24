// Shrinks assets/raw.glb (from Blender) into assets/models.glb. Positions keep full accuracy so moving parts still turn about the right point.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { quantize, reorder, weld, prune } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { statSync, rmSync } from 'node:fs';
await MeshoptEncoder.ready;
const dir = new URL('../assets/', import.meta.url).pathname;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(dir + 'raw.glb');
await doc.transform(weld(), reorder({ encoder: MeshoptEncoder }), quantize({ pattern: /^(NORMAL|COLOR_0|WEIGHTS_0|JOINTS_0)$/, quantizeNormal: 8, quantizeColor: 8, quantizeWeight: 8 }), prune({ keepLeaves: true, keepAttributes: true }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(dir + 'models.glb', doc);
rmSync(dir + 'raw.glb');
console.log('models.glb', (statSync(dir + 'models.glb').size / 1024).toFixed(0) + ' KB');
