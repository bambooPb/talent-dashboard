// ===== 유틸 =====
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const COLORS = ['#2f6fed', '#e6903c', '#2e9e6b', '#8a5cd6']; // 비교판(최대 4명)에서도 재사용

// 레이더 차트: series = [{label, values, color}]  (비교판에서 여러 명 겹치기 가능)
function radar(axes, series, size = 300) {
  const c = size / 2, r = size / 2 - 46, n = axes.length;
  const pt = (i, v) => { const a = -Math.PI / 2 + (2 * Math.PI * i) / n; return [c + r * v / 100 * Math.cos(a), c + r * v / 100 * Math.sin(a)]; };
  let s = `<svg viewBox="0 0 ${size} ${size}" width="100%" style="max-width:${size}px">`;
  [20, 40, 60, 80, 100].forEach(l => { s += `<polygon points="${axes.map((_, i) => pt(i, l).join(',')).join(' ')}" fill="none" stroke="#dfe5ef"/>`; });
  axes.forEach((a, i) => {
    const [x, y] = pt(i, 100), [lx, ly] = pt(i, 120);
    s += `<line x1="${c}" y1="${c}" x2="${x}" y2="${y}" stroke="#dfe5ef"/>`;
    s += `<text x="${lx}" y="${ly}" font-size="11" fill="#44506a" text-anchor="middle" dominant-baseline="middle">${esc(a)}</text>`;
  });
  series.forEach(se => {
    const pts = se.values.map((v, i) => pt(i, v));
    s += `<polygon points="${pts.map(p => p.join(',')).join(' ')}" fill="${se.color}" fill-opacity=".18" stroke="${se.color}" stroke-width="2"/>`;
    pts.forEach(p => { s += `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="${se.color}"/>`; });
  });
  return s + '</svg>';
}
const bars = (items, color) => items.map(([l, v]) =>
  `<div class="bar-row"><span>${esc(l)}</span><div class="bar"><i style="width:${v}%;${color ? 'background:' + color : ''}"></i></div><b>${v}</b></div>`).join('');

// ===== 검사별 해석 데이터 =====
const MBTI_AXES = [['E', 'I', '에너지 방향', '외향', '내향'], ['S', 'N', '인식 기능', '감각', '직관'], ['T', 'F', '판단 기능', '사고', '감정'], ['J', 'P', '생활 양식', '판단', '인식']];
const DISC_KEYS = ['D', 'I', 'S', 'C'];
const DISC = {
  D: { name: '주도형', desc: '결과 지향, 빠른 결단, 도전을 선호', color: '#e0524d' },
  I: { name: '사교형', desc: '사람 지향, 설득·분위기 형성에 강함', color: '#e6a23c' },
  S: { name: '안정형', desc: '협력·꾸준함, 안정적 환경에서 강함', color: '#2e9e6b' },
  C: { name: '신중형', desc: '정확성·분석, 기준과 품질을 중시', color: '#2f6fed' }
};
// 최고점 유형 + 최고점과 15점 이내인 2순위 유형(있으면)을 주 스타일로 표기
function discStyle(sc) {
  if (!sc) return '-';
  const o = DISC_KEYS.map(k => [k, Number(sc[k]) || 0]).sort((a, b) => b[1] - a[1]);
  return o[0][0] + (o[1][1] >= o[0][1] - 15 && o[1][1] > 0 ? o[1][0] : '');
}
// 애니어그램: 설문 결합문자(A/B/C × X/Y/Z) → 성격 유형 (사내 설문 기준)
const ENNEA_INFO = {
  7: { combo: 'AX', name: '열정적인 사람', motto: '나는 인생의 즐거움을 모조리 맛보겠다', traits: '쾌활함, 충동적, 성취 지향적' },
  8: { combo: 'AY', name: '도전하는 사람', motto: '나는 내 운명의 주인이다', traits: '자신감, 결단력, 남을 지배하려 함' },
  3: { combo: 'AZ', name: '성취하는 사람', motto: '나는 최고가 되어야만 한다', traits: '적응을 잘 함, 야망이 있음, 자신의 이미지를 중시함' },
  9: { combo: 'BX', name: '평화주의자', motto: '나는 드러나지 않으며, 그저 흐름을 따른다', traits: '수용적, 다른 사람을 편안하게 해줌, 스스로 만족함' },
  4: { combo: 'BY', name: '개인주의자', motto: '나는 나 자신에게도 비밀입니다', traits: '직관적, 심미적, 자신 안으로 빠져들게 됨' },
  5: { combo: 'BZ', name: '탐구자', motto: '방해하지 마세요, 혼자 생각할 시간이 필요합니다', traits: '지각 능력이 뛰어남, 혁신적, 남들과 떨어져 있음' },
  2: { combo: 'CX', name: '돕는 사람', motto: '내게 오세요, 나는 당신을 도울 수 있어요', traits: '남들을 잘 보살핌, 너그러움, 소유욕이 강함' },
  6: { combo: 'CY', name: '충실한 사람', motto: '상황이 어떻게 되든 나는 의무를 다하겠다', traits: '불안성이 있음, 책임감이 강함, 방어적' },
  1: { combo: 'CZ', name: '개혁자', motto: '나는 모든 것이 올바르게 되기를 원한다', traits: '이성적, 원칙적, 자기 관리에 철저함' }
};
const ENNEA_ORDER = [7, 8, 3, 9, 4, 5, 2, 6, 1]; // 결합문자 순서(AX~CZ)
const ENNEA_COMBO = Object.fromEntries(Object.entries(ENNEA_INFO).map(([t, v]) => [v.combo, Number(t)]));
const enneaName = n => ENNEA_INFO[n]?.name || '-';
const ENNEA_CHECK = [1, 4, 5, 6]; // 참고 기준: 자기 번호를 오인하기 쉬워 2차 설문 확인이 권장되는 결과
const ENNEA_NOTE = '1번 유형이 자기 번호라고 주로 오해하는 번호는 4번·5번·6번이다. / 3번·6번·7번 유형은 자신을 1번 유형으로 착각하는 경우가 많다.';

// 다중지능: 1~8순위(영역 이름 8개, 1순위부터)로 입력. 그래프용 환산 점수 = 1순위 100 … 8순위 13
const miScore = r => Math.round((9 - r) / 8 * 100);
const miRank = (a, axis) => a.ranks.indexOf(axis) + 1;
const miScores = a => MI_AXES.map(ax => miScore(miRank(a, ax)));
// 예전 형식(scores)을 순위로 변환 (JSON 업로드 호환)
function miFromScores(sc) { return MI_AXES.map((ax, i) => [ax, sc[i] ?? 0, i]).sort((x, y) => y[1] - x[1] || x[2] - y[2]).map(x => x[0]); }

// 프로필 이미지: 사진(p.photo)이 있으면 사진, 없거나 불러오지 못하면 마스코트로 대체
const MASCOT = 'assets/mascot.png';
function avatar(p, cls = '') {
  const safe = p.photo && !/^s*(javascript|vbscript|https?):/i.test(p.photo);
  const src = safe ? p.photo : MASCOT;
  return `<div class="avatar ${cls} ${safe ? 'photo' : 'mascot'}"><img src="${esc(src)}" alt="${esc(p.name)}" onerror="this.onerror=null;this.src='${MASCOT}';this.parentNode.className='avatar ${cls} mascot'"></div>`;
}

// ===== 검사 레지스트리 — 새 검사 추가 시 여기에 등록 =====
// key: person.assessments 의 키 / label: 탭 이름 / headline: 핵심 요약 문구 / render: 상세 화면
const ASSESSMENTS = [
  {
    key: 'mbti', label: 'MBTI',
    headline: a => a.type,
    render: a => `<div class="grid" style="grid-template-columns:1fr 1.4fr">
      <div class="card"><h3>성격유형 <small>MBTI · ${esc(a.date)}</small></h3>
        <div class="big-type">${esc(a.type)}</div>
        <div class="type-sub">선호 경향의 조합이며 우열이 아닌 '스타일'을 나타냅니다.</div>
        <div class="note">진단 결과는 참고 자료이며 단독으로 직무 배치·평가에 사용하지 않습니다.</div></div>
      <div class="card"><h3>선호 지표 <small>왼쪽 글자 기준 %</small></h3>
        ${MBTI_AXES.map(([l, r, t, ln, rn]) => { const v = a.axes[l + r]; return `<div class="dual"><div class="lbl"><b class="${v >= 50 ? 'on' : ''}">${l} ${ln} ${v}%</b><span>${t}</span><b class="${v < 50 ? 'on' : ''}">${100 - v}% ${rn} ${r}</b></div>
          <div class="track"><i style="left:0;width:${v}%;${v < 50 ? 'background:#c9d6f2' : ''}"></i><i style="right:0;width:${100 - v}%;background:${v < 50 ? 'var(--blue)' : '#c9d6f2'}"></i></div></div>`; }).join('')}</div></div>`
  },
  {
    key: 'enneagram', label: '애니어그램',
    headline: a => `${a.main}번 유형(${enneaName(a.main)})`,
    render: a => { const f = ENNEA_INFO[a.main], chk = ENNEA_CHECK.includes(a.main) && a.round !== 2;
      return `<div class="grid" style="grid-template-columns:1fr 1.5fr">
      <div class="card"><h3>성격 유형 <small>애니어그램 · ${esc(a.date)}</small></h3>
        <div class="big-type">${a.main}${a.wing ? 'w' + a.wing : ''}</div>
        <div class="type-sub">${esc(f.name)} · 결합문자 ${esc(f.combo)}</div>
        <div class="chips"><span class="chip">${a.round ? a.round + '차 설문 기준' : '설문 차수 미기재'}</span>${chk ? '<span class="chip warn">2차 설문 확인 권장</span>' : ''}</div>
        <p class="motto-q">“${esc(f.motto)}”</p>
        <div class="kv"><span>주요 특성</span><span>${esc(f.traits)}</span></div>
        <div class="note">${esc(ENNEA_NOTE)}</div></div>
      <div class="card"><h3>유형 기준표 <small>결합문자 → 성격 유형</small></h3>
        <table class="ennea-t"><tr><th>결합</th><th>유형</th><th>이름</th><th>주요 특성</th></tr>
        ${ENNEA_ORDER.map(t => { const v = ENNEA_INFO[t]; return `<tr class="${t === a.main ? 'me' : ''}"><td>${v.combo}</td><td><b>${t}</b></td><td>${esc(v.name)}</td><td>${esc(v.traits)}</td></tr>`; }).join('')}</table>
        ${a.scores ? `<h3 style="margin-top:14px">유형별 점수 <small>선택 입력</small></h3>${bars(a.scores.map((v, i) => [(i + 1) + ' ' + enneaName(i + 1), v]))}` : ''}</div></div>`; }
  },
  {
    key: 'disc', label: 'DISC',
    headline: a => discStyle(a.scores),
    render: a => { const st = discStyle(a.scores), L = st.split('');
      return `<div class="grid" style="grid-template-columns:1fr 1.4fr">
      <div class="card"><h3>행동유형 <small>DISC · ${esc(a.date)}</small></h3>
        <div class="big-type">${esc(st)}</div>
        <div class="type-sub">${L.map(l => esc(DISC[l].name)).join(' + ')}</div>
        ${L.map(l => `<div class="kv"><span>${l} ${esc(DISC[l].name)}</span><span>${esc(DISC[l].desc)}</span></div>`).join('')}
        <div class="note">점수가 가장 높은 유형(및 근접한 2순위)을 주 스타일로 표시합니다.</div></div>
      <div class="card"><h3>유형별 점수</h3>${DISC_KEYS.map(k => `<div class="bar-row"><span>${k} ${DISC[k].name}</span><div class="bar"><i style="width:${a.scores[k]}%;background:${DISC[k].color}"></i></div><b>${a.scores[k]}</b></div>`).join('')}
        ${radar(DISC_KEYS.map(k => k + ' ' + DISC[k].name), [{ values: DISC_KEYS.map(k => a.scores[k]), color: COLORS[0] }], 240)}</div></div>`; }
  },
  {
    key: 'mi', label: '다중지능',
    headline: a => a.ranks.slice(0, 2).join('·'),
    render: a => `<div class="grid" style="grid-template-columns:1fr 1fr">
      <div class="card"><h3>다중지능 프로파일 <small>${esc(a.date)} · 순위 기준</small></h3>${radar(MI_AXES, [{ values: miScores(a), color: COLORS[0] }], 320)}
        <div class="note">바깥쪽일수록 상위 순위입니다(1순위 100 ~ 8순위 13으로 환산).</div></div>
      <div class="card"><h3>영역별 순위</h3>${a.ranks.map((ax, i) => `<div class="bar-row" style="grid-template-columns:52px 84px 1fr"><b>${i + 1}순위</b><span>${esc(ax)}</span><div class="bar"><i style="width:${miScore(i + 1)}%;${i < 2 ? '' : 'opacity:.55'}"></i></div></div>`).join('')}</div></div>`
  },
  {
    key: 'strengths', label: '강점혁명',
    headline: a => a.top.slice(0, 3).join('·'),
    render: a => {
      const dom = {}; a.top.forEach(t => { const d = STRENGTH_DOMAIN[t] || '기타'; dom[d] = (dom[d] || 0) + 1; });
      return `<div class="grid" style="grid-template-columns:1.3fr 1fr">
      <div class="card"><h3>Top 5 강점 <small>${esc(a.date)}</small></h3><div class="top5">${a.top.map((t, i) => {
        const d = STRENGTH_DOMAIN[t] || '기타'; return `<div class="item"><span class="no">${i + 1}</span><b>${esc(t)}</b><em class="d-${d.split(' ')[0]}">${esc(d)}</em></div>`; }).join('')}</div></div>
      <div class="card"><h3>영역 분포</h3>${bars(['실행력', '영향력', '관계구축', '전략적 사고'].map(d => [d, (dom[d] || 0) * 20]), 'var(--purple)')}
        <div class="note">Top 5 중 각 영역에 속한 강점의 비중(1개=20)입니다.</div></div></div>`;
    }
  }
  // 추가 예시: { key:'disc', label:'DISC', headline:a=>a.type, render:a=>`...` }
];
// 탭·입력 순서: 애니어그램 → MBTI → DISC → 강점혁명 → 다중지능 (목록에 없는 새 검사는 뒤에 붙음)
const ASSESSMENT_ORDER = ['enneagram', 'mbti', 'disc', 'strengths', 'mi'];
const orderOf = k => { const i = ASSESSMENT_ORDER.indexOf(k); return i < 0 ? 99 : i; };
ASSESSMENTS.sort((x, y) => orderOf(x.key) - orderOf(y.key));

// ===== 화면 상태 =====
let current = PEOPLE[0].id, subTab = 'overall';
const person = () => PEOPLE.find(p => p.id === current);

function fitList(p) {
  const e = Object.entries(p.jobFit || {}).sort((a, b) => b[1] - a[1]);
  if (!e.length) return `<div class="pending">직무 맞춤 등급 데이터 입력 대기 중</div>`;
  return e.map(([j, v], i) => `<div class="fit-row ${i === 0 ? 'top' : ''}"><span>${esc(j)}</span><div class="bar"><i style="width:${v}%"></i></div><b>${v}%</b></div>`).join('');
}

function header(p) {
  const done = ASSESSMENTS.filter(a => p.assessments[a.key]);
  const top = Object.entries(p.jobFit || {}).sort((a, b) => b[1] - a[1]);
  return `<div class="grid row1">
    <div class="card profile">${avatar(p)}<div>
      <h2>${esc(p.name)}<span class="pg">${esc(p.grade)}</span></h2>
      <p>${esc(p.dept)} · ${esc(p.team)}</p><p>현재 직무 <b>${esc(p.role)}</b></p><p>재직 ${esc(p.tenure)}</p>
      <div class="chips">${p.tags.map(t => `<span class="chip ${t.includes('없음') ? '' : 'ok'}">${esc(t)}</span>`).join('')}<span class="chip">검사 ${done.length}/${ASSESSMENTS.length}</span></div></div></div>
    <div class="card"><h3>핵심 프로파일 한눈에 보기</h3><div class="keys">
      <div class="key"><b>핵심 강점</b><span class="big">${esc((p.assessments.strengths?.top || []).slice(0, 2).join('·') || '-')}</span><span>강점혁명 Top</span></div>
      <div class="key"><b>MBTI</b><span class="big">${esc(p.assessments.mbti?.type || '-')}</span><span>성격 유형</span></div>
      <div class="key"><b>애니어그램</b><span class="big">${p.assessments.enneagram ? p.assessments.enneagram.main + (p.assessments.enneagram.wing ? 'w' + p.assessments.enneagram.wing : '') : '-'}</span><span>${p.assessments.enneagram ? esc(enneaName(p.assessments.enneagram.main)) : '데이터 없음'}</span></div>
      <div class="key"><b>DISC</b><span class="big">${esc(discStyle(p.assessments.disc?.scores))}</span><span>${p.assessments.disc ? discStyle(p.assessments.disc.scores).split('').map(l => DISC[l].name).join('·') : '데이터 없음'}</span></div>
      <div class="key"><b>다중지능</b><span class="big">${esc(p.assessments.mi ? ASSESSMENTS.find(x => x.key === 'mi').headline(p.assessments.mi) : '-')}</span><span>1·2순위 영역</span></div></div></div></div>`;
}

function overall(p) {
  const a = p.assessments, mi = a.mi;
  const lines = [];
  if (a.mbti && a.enneagram) lines.push(`성격: ${a.mbti.type} / 애니어그램 ${a.enneagram.main}번(${enneaName(a.enneagram.main)}) 성향이 확인됩니다.`);
  if (a.disc) lines.push(`DISC 행동유형은 ${discStyle(a.disc.scores)}형(${discStyle(a.disc.scores).split('').map(l => DISC[l].name).join('+')})입니다.`);
  if (a.strengths) lines.push(`강점혁명 상위 강점은 ${a.strengths.top.slice(0, 3).join(', ')}입니다.`);
  if (mi) lines.push(`다중지능은 1순위 ${mi.ranks[0]}, 2순위 ${mi.ranks[1]}, 3순위 ${mi.ranks[2]} 영역이며 ${mi.ranks[7]}은(는) 8순위입니다.`);
  return `<div class="grid row3">
    <div class="card"><h3>역량 종합 프로파일 <small>다중지능 기준</small></h3>${mi ? radar(MI_AXES, [{ values: miScores(mi), color: COLORS[0] }], 300) : '<div class="pending">검사 데이터 없음</div>'}</div>
    <div class="card summary"><h3>검사 종합 요약 <small>사실 기반 자동 요약</small></h3><ul>${lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>
      <div class="note">진단 결과는 참고 자료이며 채용·평가·배치의 단독 근거로 사용하지 않습니다.</div></div>
    <div class="card"><h3>직무 적합도 분석 <span class="badge demo">가상 산식</span></h3>${fitList(p)}
      <div class="note">직무별 맞춤 등급 기준 데이터가 입력되면 검사 결과 기반으로 자동 산출되도록 확장합니다.</div></div></div>`;
}

function renderProfile() {
  const p = person(), host = $('#view-profile');
  const tabs = [{ key: 'overall', label: '종합 분석' }, ...ASSESSMENTS];
  let body;
  if (subTab === 'overall') body = (window.overallView || overall)(p);
  else { const def = ASSESSMENTS.find(x => x.key === subTab); body = p.assessments[subTab] ? def.render(p.assessments[subTab]) : `<div class="card"><div class="pending">${def.label} 검사 데이터가 없습니다.</div></div>`; }
  host.innerHTML = header(p) + `<div class="tabs sub-tabs">${tabs.map(t => `<button class="tab ${t.key === subTab ? 'active' : ''}" data-sub="${t.key}">${t.label}</button>`).join('')}</div>` + body;
  host.querySelectorAll('[data-sub]').forEach(b => b.onclick = () => { subTab = b.dataset.sub; renderProfile(); });
}

// ===== 이벤트 =====
document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => {
  document.querySelectorAll('[data-view]').forEach(x => x.classList.toggle('active', x === b));
  $('#view-profile').hidden = b.dataset.view !== 'profile'; $('#view-compare').hidden = b.dataset.view !== 'compare';
});
const si = $('#search'), sl = $('#searchList');
function showList() {
  const q = si.value.trim().toLowerCase();
  const m = PEOPLE.filter(p => !q || [p.name, p.dept, p.team, p.role].join(' ').toLowerCase().includes(q));
  sl.innerHTML = m.map(p => `<li data-id="${p.id}">${esc(p.name)}<small>${esc(p.dept)} · ${esc(p.role)}</small></li>`).join('') || '<li>결과 없음</li>';
  sl.style.display = 'block';
}
si.onfocus = si.oninput = showList;
sl.onclick = e => { const li = e.target.closest('li[data-id]'); if (li) { current = li.dataset.id; subTab = 'overall'; si.value = ''; sl.style.display = 'none'; renderProfile(); } };
document.addEventListener('click', e => { if (!e.target.closest('.search')) sl.style.display = 'none'; });

renderProfile();
