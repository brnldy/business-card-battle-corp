// Solucionadores genéricos para um esqueleto humano qualquer (aqui, o da Quaternius): nada aqui sabe de cartas ou de
// mesa. Tudo no espaço do mundo, a partir da pose que a animação acabou de dar (mixer.update antes), e escrito de
// volta como rotação local de cada osso. Ver qagent.js para a ordem por quadro.
import * as THREE from 'three';

const V3 = () => new THREE.Vector3();
const Q = () => new THREE.Quaternion();
const _v = V3(), _w = V3(), _u = V3(), _q = Q(), _q2 = Q(), _pq = Q();
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/** rotação no mundo de um osso (a matriz do mundo precisa estar em dia) */
export const worldQ = (b, out = Q()) => b.getWorldQuaternion(out);
export const worldP = (b, out = V3()) => out.setFromMatrixPosition(b.matrixWorld);
/** põe a rotação no mundo de um osso (o pai precisa estar em dia) e atualiza a matriz dele e dos filhos */
export function setWorldQ(b, qw) {
  b.parent.getWorldQuaternion(_pq);
  b.quaternion.copy(_pq.invert().multiply(qw));
  b.updateMatrixWorld(true);
}
/** gira um osso por uma rotação dada no mundo (pré-multiplica a rotação no mundo dele) */
export function rotateWorld(b, dq) { setWorldQ(b, worldQ(b, _q2).premultiply(dq)); }

/**
 * IK analítico de dois ossos (braço → antebraço) com vetor de polo. Põe o punho em `target` (mundo) com o cotovelo
 * no plano que contém o polo. Mantém o comprimento dos ossos; se o alvo está longe demais, estica até 99,9%.
 * Devolve o cotovelo resultante.
 */
export function twoBone(upper, lower, end, target, pole, out = V3()) {
  const S = worldP(upper, V3()), E = worldP(lower, V3()), W = worldP(end, V3());
  const a = S.distanceTo(E), b = E.distanceTo(W);
  const toT = V3().subVectors(target, S); let d = toT.length();
  d = clamp(d, Math.abs(a - b) + 1e-4, (a + b) * 0.999);
  const n = toT.normalize();
  const cosA = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
  const p = V3().copy(pole).addScaledVector(n, -pole.dot(n));
  if (p.lengthSq() < 1e-8) p.set(0, -1, 0).addScaledVector(n, n.y);
  p.normalize();
  const Ed = V3().copy(S).addScaledVector(n, a * cosA).addScaledVector(p, a * sinA);
  // braço: do cotovelo atual para o desejado
  rotateWorld(upper, _q.setFromUnitVectors(E.sub(S).normalize(), V3().subVectors(Ed, S).normalize()));
  // antebraço: do punho atual para o alvo
  const E2 = worldP(lower, V3()), W2 = worldP(end, V3());
  const Wd = V3().copy(S).addScaledVector(n, d);
  rotateWorld(lower, _q.setFromUnitVectors(W2.sub(E2).normalize(), Wd.sub(E2).normalize()));
  return out.copy(Ed);
}

/**
 * Aponta uma corrente (pescoço → cabeça) para um ponto, dividindo a rotação entre os ossos, com limites de giro
 * (yaw) e de aceno (pitch) medidos no referencial do tronco. fwdL = a frente da cabeça no espaço do osso.
 */
export function lookAt(chain /* [{bone, share}] */, head, fwdL, point, { yaw = 1.1, up = 0.45, down = 0.7, weight = 1 } = {}) {
  const hp = worldP(head, V3());
  const want = V3().subVectors(point, hp).normalize();
  const fw = V3().copy(fwdL).applyQuaternion(worldQ(head, Q()));
  // limites no referencial do pai da corrente (o tronco): giro e aceno
  const base = worldQ(chain[0].bone.parent, Q()), bi = Q().copy(base).invert();
  const wl = V3().copy(want).applyQuaternion(bi), fl = V3().copy(fw).applyQuaternion(bi);
  const yawOf = (v) => Math.atan2(v.x, v.z), pitchOf = (v) => Math.asin(clamp(v.y, -1, 1));
  const y0 = yawOf(fl), p0 = pitchOf(fl);
  const y1 = clamp(yawOf(wl), y0 - yaw, y0 + yaw), p1 = clamp(pitchOf(wl), p0 - down, p0 + up);
  const lim = V3(Math.sin(y1) * Math.cos(p1), Math.sin(p1), Math.cos(y1) * Math.cos(p1)).applyQuaternion(base);
  const dq = Q().setFromUnitVectors(fw.normalize(), lim.normalize());
  const id = Q();
  for (const { bone, share } of chain) rotateWorld(bone, _q.slerpQuaternions(id, dq, share * weight));
}

/** mola criticamente amortecida (vetor): x segue alvo com frequência w (rad/s) */
export function springV(st, target, w, dt) {
  st.v ??= V3();
  const f = 1 + 2 * dt * w, oo = w * w, hoo = dt * oo, hhoo = dt * hoo, det = 1 / (f + hhoo);
  const x = st.x, v = st.v;
  const nx = _u.copy(x).multiplyScalar(f).addScaledVector(v, dt).addScaledVector(target, hhoo).multiplyScalar(det);
  v.addScaledVector(_v.copy(target).sub(x), hoo).multiplyScalar(det);
  x.copy(nx);
  return x;
}
