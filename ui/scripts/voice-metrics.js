// Ligação de voz: métricas por turno no console (voiceStats() → p50/p95).
// Diagnóstico sem texto na tela: o FAB não exibe nada disso.

window.voiceMetrics = [];
function vcPct(xs, p){
  if (!xs.length) return null;
  var s = xs.slice().sort(function(a, b){ return a - b; });
  return Math.round(s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))]);
}
window.voiceStats = function(){
  var keys = ['sttMs', 'speechToQueue', 'queueToReply', 'speechToAudio', 'bargeStopMs'];
  var out = {};
  keys.forEach(function(k){
    var xs = window.voiceMetrics.map(function(m){ return m[k]; })
      .filter(function(v){ return typeof v === 'number'; });
    out[k] = { n: xs.length, p50: vcPct(xs, 0.5), p95: vcPct(xs, 0.95) };
  });
  console.table(out);
  return out;
};
