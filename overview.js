// ===== 종합 분석 화면 =====
// 5개 검사(애니어그램 · MBTI · DISC · 강점혁명 · 다중지능)를 표·그래프로 한 화면에 정리합니다.
// 색상: dataviz 기준 범주형 팔레트(검증 통과) / 막대는 얇게, 값은 끝에, 나머지는 호버·표로 제공
(function () {
  const C = { blue: '#257de0', orange: '#f47230', aqua: '#00b894', yellow: '#f2a600', red: '#ec4647', green: '#008a17', grey: '#c9d1de' };
  const DISC_COLOR = { D: C.red, I: C.yellow, S: C.green, C: C.blue };
  DISC_KEYS.forEach(k => { DISC[k].color = DISC_COLOR[k]; }); // 다른 화면과 색 통일
  const DOM_COLOR = { '실행력': C.blue, '영향력': C.orange, '관계구축': C.aqua, '전략적 사고': C.yellow };
  const DOMAINS = Object.keys(DOM_COLOR);
  const tip = t => `data-tip="${esc(t)}"`;
  const withData = k => PEOPLE.filter(p => p.assessments[k]);
  const pct = (n, d) => d ? Math.round(n / d * 100) : 0;
  const na = '<span class="na">데이터 없음</span>';
  const pendingCard = (title, k) => `<div class="card"><h3>${title}</h3><div class="pending">${k} 검사 데이터가 없습니다.</div></div>`;
  const domOf = t => STRENGTH_DOMAIN[t] || '기타';

  // ---------- 툴팁 (한 번만 등록) ----------
  if (!document.getElementById('tip')) {
    const el = document.createElement('div'); el.id = 'tip'; document.body.appendChild(el);
    document.addEventListener('mouseover', e => { const t = e.target.closest && e.target.closest('[data-tip]'); if (!t) { el.style.display = 'none'; return; } el.textContent = t.dataset.tip; el.style.display = 'block'; });
    document.addEventListener('mousemove', e => { if (el.style.display === 'block') { el.style.left = Math.max(8, Math.min(e.clientX + 14, innerWidth - el.offsetWidth - 8)) + 'px'; el.style.top = (e.clientY + 16) + 'px'; } });
  }

  // ---------- 1. 검사 결과 요약표 ----------
  function summaryTable(p) {
    const a = p.assessments, e = a.enneagram, m = a.mbti, d = a.disc, s = a.strengths, mi = a.mi, rows = [];
    rows.push(['애니어그램', e ? `<b>${e.main}번 ${esc(enneaName(e.main))}</b> <small>결합 ${ENNEA_INFO[e.main].combo}</small>` : na,
      e ? esc(ENNEA_INFO[e.main].traits) : '', e ? (e.round ? e.round + '차 설문 · ' : '') + esc(e.date) : '']);
    rows.push(['MBTI', m ? `<b class="mono">${esc(m.type)}</b>` : na,
      m ? MBTI_AXES.map(([l, r, t, ln, rn]) => { const v = m.axes[l + r]; return v >= 50 ? `${ln} ${v}` : `${rn} ${100 - v}`; }).join(' · ') + (m.assumed ? ' <small class="warn-t">(비율 미입력 · 임시값)</small>' : '') : '', m ? esc(m.date) : '']);
    rows.push(['DISC', d ? `<b class="mono">${esc(discStyle(d.scores))}</b> <small>${discStyle(d.scores).split('').map(l => DISC[l].name).join('+')}</small>` : na,
      d ? DISC_KEYS.map(k => `${k} ${d.scores[k]}`).join(' · ') : '', d ? esc(d.date) : '']);
    rows.push(['강점혁명', s ? s.top.map((t, i) => `<span class="schip" ${tip(domOf(t))}><i style="background:${DOM_COLOR[domOf(t)] || C.grey}"></i>${i + 1} ${esc(t)}</span>`).join('') : na,
      s ? DOMAINS.map(dm => { const n = s.top.filter(t => domOf(t) === dm).length; return n ? `${dm} ${n}` : ''; }).filter(Boolean).join(' · ') : '', s ? esc(s.date) : '']);
    rows.push(['다중지능', mi ? `<b>${esc(mi.ranks[0])}</b> › ${esc(mi.ranks[1])} › ${esc(mi.ranks[2])}` : na,
      mi ? `하위 · ${esc(mi.ranks[6])}, ${esc(mi.ranks[7])}` : '', mi ? esc(mi.date) : '']);
    return `<div class="card"><h3>검사 결과 요약표 <small>애니어그램 → MBTI → DISC → 강점혁명 → 다중지능</small></h3>
      <table class="ov-table"><tr><th>검사</th><th>결과</th><th>세부</th>${window.NCS_MODE ? '' : '<th>검사일</th>'}</tr>
      ${rows.map(r => `<tr><td class="k">${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td>${window.NCS_MODE ? '' : `<td class="d">${r[3]}</td>`}</tr>`).join('')}</table></div>`;
  }

  // ---------- 2. 종합 해석(사실 기반) + 직무 적합도 ----------
  function insights(p) {
    const a = p.assessments, L = [];
    if (a.enneagram) L.push(`애니어그램은 <b>${a.enneagram.main}번(${esc(enneaName(a.enneagram.main))})</b>입니다. “${esc(ENNEA_INFO[a.enneagram.main].motto)}”`);
    if (a.mbti) L.push(`MBTI는 <b>${esc(a.mbti.type)}</b>${a.mbti.assumed ? ' (선호 비율은 미입력)' : ''}입니다.`);
    if (a.disc) { const o = DISC_KEYS.map(k => [k, a.disc.scores[k]]).sort((x, y) => y[1] - x[1]);
      L.push(`DISC는 <b>${o[0][0]}(${DISC[o[0][0]].name}) ${o[0][1]}</b>가 가장 높고 <b>${o[3][0]} ${o[3][1]}</b>가 가장 낮습니다.`); }
    if (a.strengths) { const c = {}; a.strengths.top.forEach(t => { c[domOf(t)] = (c[domOf(t)] || 0) + 1; });
      const o = Object.entries(c).sort((x, y) => y[1] - x[1]);
      L.push(`강점 Top5는 <b>${o.map(([d, n]) => d + ' ' + n).join(' · ')}</b>로 분포합니다.`); }
    if (a.mi) L.push(`다중지능은 1순위 <b>${esc(a.mi.ranks[0])}</b>, 2순위 <b>${esc(a.mi.ranks[1])}</b>입니다.`);
    return `<div class="card"><h3>종합 해석 <small>검사 결과에 근거한 사실 요약</small></h3>
      <ul class="ov-list">${L.map(x => `<li>${x}</li>`).join('') || '<li>입력된 검사가 없습니다.</li>'}</ul>
      <div class="note">진단 결과는 참고 자료이며 채용·평가·배치의 단독 근거로 사용하지 않습니다.</div></div>`;
  }

  // ---------- 3. 애니어그램 다이어그램 ----------
  function enneaCard(p) {
    const e = p.assessments.enneagram; if (!e) return pendingCard('애니어그램', '애니어그램');
    const cx = 200, cy = 150, R = 100, pos = t => { const ang = (-90 + 40 * (t % 9)) * Math.PI / 180; return [cx + R * Math.cos(ang), cy + R * Math.sin(ang), Math.cos(ang)]; };
    const line = (arr, close) => `<polyline points="${arr.concat(close ? [arr[0]] : []).map(t => pos(t).slice(0, 2).map(v => v.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="#c2c2c2" stroke-width="1"/>`;
    let s = `<svg viewBox="0 0 400 300" width="100%" role="img" aria-label="애니어그램 ${e.main}번">
      <circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="#e7e7e7"/>${line([3, 6, 9], true)}${line([1, 4, 2, 8, 5, 7], true)}`;
    for (let t = 1; t <= 9; t++) {
      const [x, y, c] = pos(t), me = t === e.main, lx = cx + (R + 27) * Math.cos((-90 + 40 * (t % 9)) * Math.PI / 180), ly = cy + (R + 27) * Math.sin((-90 + 40 * (t % 9)) * Math.PI / 180);
      s += `<g ${tip(`${t}번 ${enneaName(t)} (${ENNEA_INFO[t].combo}) — ${ENNEA_INFO[t].traits}`)}><circle cx="${x}" cy="${y}" r="${me ? 17 : 13}" fill="${me ? C.blue : '#fff'}" stroke="${me ? '#fff' : '#c2c2c2'}" stroke-width="2"/>
        <text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-size="${me ? 14 : 12}" font-weight="${me ? 700 : 500}" fill="${me ? '#fff' : '#666'}">${t}</text>
        <text x="${lx}" y="${ly}" text-anchor="${c > 0.3 ? 'start' : c < -0.3 ? 'end' : 'middle'}" dominant-baseline="central" font-size="10.5" font-weight="${me ? 700 : 400}" fill="${me ? '#191919' : '#666'}">${esc(enneaName(t))}</text></g>`;
    }
    return `<div class="card"><h3>애니어그램 <small>${e.round ? e.round + '차 설문' : ''} · 결합문자 ${ENNEA_INFO[e.main].combo}</small></h3>${s}
      <p class="motto-q">“${esc(ENNEA_INFO[e.main].motto)}”</p>${ENNEA_CHECK.includes(e.main) && e.round !== 2 ? '<div class="chips"><span class="chip warn">2차 설문 확인 권장</span></div>' : ''}</div>`;
  }

  // ---------- 4. MBTI 빙고판 (16유형 중 해당 유형 칠하기) ----------
  const MBTI_GRID = ['ISTJ', 'ISFJ', 'INFJ', 'INTJ', 'ISTP', 'ISFP', 'INFP', 'INTP', 'ESTP', 'ESFP', 'ENFP', 'ENTP', 'ESTJ', 'ESFJ', 'ENFJ', 'ENTJ'];
  function mbtiCard(p) {
    const m = p.assessments.mbti; if (!m) return pendingCard('MBTI', 'MBTI');
    const g = withData('mbti'), cnt = t => g.filter(x => x.assessments.mbti.type === t).length;
    const line = MBTI_AXES.map(([l, r, t, ln, rn]) => { const v = m.axes[l + r]; return v >= 50 ? `${l} ${ln}${m.assumed ? '' : ' ' + v}` : `${r} ${rn}${m.assumed ? '' : ' ' + (100 - v)}`; }).join(' · ');
    return `<div class="card"><h3>${window.NCS_MODE ? 'MBTI' : 'MBTI 빙고판'} <small>${esc(m.type)}${window.NCS_MODE ? '' : ' · ' + esc(m.date)}</small></h3>
      <div class="bingo" role="img" aria-label="MBTI ${esc(m.type)}">${MBTI_GRID.map(t => `<div class="bg-cell ${t === m.type ? 'on' : ''}" ${tip(t + (g.length >= 2 ? ` · 집단 ${g.length}명 중 ${cnt(t)}명` : ''))}>${t}</div>`).join('')}</div>
      <div class="mb-line"><b>${esc(m.type)}</b><span>${line}</span></div>
      ${m.assumed ? '<div class="note warn-t">선호 비율이 입력되지 않아 유형 글자만 표시했습니다.</div>' : '<div class="note">색칠된 칸이 해당 유형입니다. 문자 옆 숫자는 선호 비율(%)입니다.</div>'}</div>`;
  }

  // ---------- 5. DISC 분포도 (4분면 + 집단 분포) ----------
  // 좌표: 가로 = (I+S)-(D+C) 사람 중심(오른쪽) ↔ 과업 중심(왼쪽), 세로 = (D+I)-(S+C) 외향·능동(위) ↔ 내향·신중(아래)
  function discCard(p) {
    const d = p.assessments.disc; if (!d) return pendingCard('DISC', 'DISC');
    const S = d.scores, st = discStyle(S), first = st[0], g = withData('disc');
    const W = 340, H = 300, X0 = 10, Y0 = 10, PW = W - 20, PH = H - 20, DOM = 0.6;
    const pt = sc => { const x = (sc.I + sc.S - sc.D - sc.C) / 200, y = (sc.D + sc.I - sc.S - sc.C) / 200, cl = v => Math.max(-0.94, Math.min(0.94, v / DOM));
      return [X0 + PW / 2 + cl(x) * PW / 2, Y0 + PH / 2 - cl(y) * PH / 2]; };
    const quad = { D: [X0, Y0], I: [X0 + PW / 2, Y0], S: [X0 + PW / 2, Y0 + PH / 2], C: [X0, Y0 + PH / 2] };
    const lab = { D: [X0 + 8, Y0 + 18, 'start'], I: [X0 + PW - 8, Y0 + 18, 'end'], S: [X0 + PW - 8, Y0 + PH - 10, 'end'], C: [X0 + 8, Y0 + PH - 10, 'start'] };
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="DISC 분포도 ${esc(st)}">`;
    DISC_KEYS.forEach(k => { s += `<rect x="${quad[k][0]}" y="${quad[k][1]}" width="${PW / 2}" height="${PH / 2}" fill="${DISC_COLOR[k]}" fill-opacity="${k === first ? 0.26 : 0.08}"/>`;
      s += `<text x="${lab[k][0]}" y="${lab[k][1]}" text-anchor="${lab[k][2]}" font-size="13" font-weight="${k === first ? 800 : 600}" fill="${k === first ? '#191919' : '#666'}">${k} ${DISC[k].name}</text>`; });
    s += `<line x1="${X0}" y1="${Y0 + PH / 2}" x2="${X0 + PW}" y2="${Y0 + PH / 2}" stroke="#c2c2c2"/><line x1="${X0 + PW / 2}" y1="${Y0}" x2="${X0 + PW / 2}" y2="${Y0 + PH}" stroke="#c2c2c2"/>`;
    g.forEach(x => { if (x.id === p.id) return; const [px, py] = pt(x.assessments.disc.scores);
      s += `<circle cx="${px}" cy="${py}" r="5" fill="#9aa5b8" fill-opacity=".75" stroke="#fff" stroke-width="2" ${tip(`${x.name} · ${discStyle(x.assessments.disc.scores)}`)}/>`; });
    const [mx, my] = pt(S), right = mx < X0 + PW * 0.62;
    s += `<circle cx="${mx}" cy="${my}" r="9" fill="${DISC_COLOR[first]}" stroke="#fff" stroke-width="3" ${tip(`${p.name} · ${st}`)}/>
      <text x="${mx + (right ? 14 : -14)}" y="${my + 4}" text-anchor="${right ? 'start' : 'end'}" font-size="12" font-weight="800" fill="#191919" paint-order="stroke" stroke="#fff" stroke-width="3">${esc(p.name)} ${esc(st)}</text></svg>`;
    return `<div class="card"><h3>DISC 분포도 <small>${esc(d.date)}</small></h3>
      <div class="dsc-wrap"><div class="dsc-plot">${s}</div>
        <div class="dsc-side"><div class="dsc-type" style="border-color:${DISC_COLOR[first]}"><small>해당 유형</small><b>${esc(st)}형</b><span>${st.split('').map(l => DISC[l].name).join(' + ')}</span></div>
          ${DISC_KEYS.map(k => `<div class="dsc-sc ${k === first ? 'on' : ''}" ${tip(`${k} ${DISC[k].name}: ${S[k]}`)}><i style="background:${DISC_COLOR[k]}"></i><span>${k} ${DISC[k].name}</span><b>${S[k]}</b></div>`).join('')}</div></div>
      <div class="note">${g.length >= 2 ? `회색 점: 같은 집단 ${g.length - 1}명 · ` : ''}가로 (I+S)−(D+C), 세로 (D+I)−(S+C) 점수 기준의 참고용 도식입니다.</div></div>`;
  }

  // ---------- 6. 강점혁명 34칸 (대유형별 전체 나열, Top5만 색칠) ----------
  function strengthCard(p) {
    const s = p.assessments.strengths; if (!s) return pendingCard('강점혁명', '강점혁명');
    const g = withData('strengths'), has = t => pct(g.filter(x => x.assessments.strengths.top.includes(t)).length, g.length);
    const rank = t => s.top.indexOf(t) + 1;
    return `<div class="card"><h3>강점혁명 34 <small>${esc(s.date)} · 색칠 = 내 Top 5</small></h3>
      <div class="st-grid">${DOMAINS.map(dm => { const items = Object.keys(STRENGTH_DOMAIN).filter(t => STRENGTH_DOMAIN[t] === dm);
        return `<div class="st-dom"><div class="st-dh"><i style="background:${DOM_COLOR[dm]}"></i>${dm} <small>${items.filter(t => rank(t)).length}/${items.length}</small></div>
          <div class="st-tiles">${items.map(t => { const r = rank(t);
            return `<div class="st-tile ${r ? 'on' : ''} ${dm === '전략적 사고' ? 'ylw' : ''}" style="${r ? `background:${DOM_COLOR[dm]}` : ''}" ${tip(`${t} · ${dm}${r ? ` · ${r}순위` : ''}${g.length >= 3 ? ` · 집단 ${g.length}명 중 ${has(t)}%가 Top5 보유` : ''}`)}>${r ? `<b>${r}</b>` : ''}${esc(t)}</div>`; }).join('')}</div></div>`; }).join('')}</div>
      ${window.NCS_MODE ? `<div class="st-text">${s.top.slice(0, 5).map((t, i) => `<span><b>${i + 1}순위</b> ${esc(t)}</span>`).join('')}</div>` : ''}
      ${s.top.some(t => !STRENGTH_DOMAIN[t]) ? '<div class="note warn-t">분류표에 없는 강점이 있어 일부는 표시되지 않았습니다.</div>' : ''}</div>`;
  }

  // ---------- 7. 다중지능 ----------
  function miCard(p) {
    const mi = p.assessments.mi; if (!mi) return pendingCard('다중지능', '다중지능');
    return `<div class="card"><h3>다중지능 <small>${esc(mi.date)} · 순위 기준</small></h3>${radar(MI_AXES, [{ values: miScores(mi), color: C.blue }], 300)}
      <div class="rank-chips">${mi.ranks.map((r, i) => `<span class="${i < 3 ? 'top' : ''}" ${tip(`${i + 1}순위 ${r}`)}><b>${i + 1}</b>${esc(r)}</span>`).join('')}</div>
      <div class="note">바깥쪽일수록 상위 순위 (1순위 100 ~ 8순위 13으로 환산)</div></div>`;
  }

  // ---------- 8. 조직 내 분포 ----------
  function dist(title, cats, me, who) {
    const mx = Math.max(...cats.map(c => c.n), 1), tot = cats.reduce((s, c) => s + c.n, 0), mine = cats.find(c => c.k === me);
    return `<div class="card"><h3>${title}</h3>
      ${cats.map(c => `<div class="ds-row ${c.k === me ? 'me' : ''}" ${tip(`${c.label}: ${c.n}명 (${pct(c.n, tot)}%)`)}><span>${esc(c.label)}</span><div class="ds-track"><i style="width:${c.n / mx * 100}%"></i></div><b>${c.k === me ? c.n : ''}</b></div>`).join('')}
      <div class="note">${mine ? `<b>${esc(who)}</b>: ${esc(mine.label)} — 전체 ${tot}명 중 ${mine.n}명 (${pct(mine.n, tot)}%)` : '본인 데이터 없음'}</div></div>`;
  }
  function distributions(p) {
    const a = p.assessments, N = PEOPLE.length; if (N < 2) return '';
    const cnt = (list, key) => { const m = {}; list.forEach(x => { const k = key(x); if (k != null) m[k] = (m[k] || 0) + 1; }); return m; };
    // 애니어그램 1~9
    const en = cnt(withData('enneagram'), x => x.assessments.enneagram.main);
    const enC = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(t => ({ k: t, label: `${t} ${enneaName(t)}`, n: en[t] || 0 }));
    // MBTI: 상위 7 + 본인
    const mb = cnt(withData('mbti'), x => x.assessments.mbti.type);
    let mbC = Object.entries(mb).sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])).map(([k, n]) => ({ k, label: k, n }));
    const myT = a.mbti?.type; let top = mbC.slice(0, 7); if (myT && !top.find(c => c.k === myT)) top.push(mbC.find(c => c.k === myT)); mbC = top;
    const rest = Object.keys(mb).length - mbC.length;
    // DISC 주 스타일 첫 글자
    const dc = cnt(withData('disc'), x => discStyle(x.assessments.disc.scores)[0]);
    const dcC = DISC_KEYS.map(k => ({ k, label: `${k} ${DISC[k].name}`, n: dc[k] || 0 }));
    // 다중지능 1순위
    const m1 = cnt(withData('mi'), x => x.assessments.mi.ranks[0]);
    const miC = MI_AXES.map(k => ({ k, label: k, n: m1[k] || 0 })).sort((x, y) => y.n - x.n);
    return `<div class="ov-sec"><h2>조직 내 위치 <small>업로드된 ${N}명 기준 · 파란 막대가 ${esc(p.name)}</small></h2>
      <div class="grid dist-grid">${dist('애니어그램 유형 분포', enC, a.enneagram?.main, p.name)}${dist('MBTI 유형 분포' + (rest > 0 ? ` <small>상위 ${mbC.length}개</small>` : ''), mbC, myT, p.name)}${dist('DISC 주 스타일 분포 <small>첫 글자</small>', dcC, a.disc ? discStyle(a.disc.scores)[0] : null, p.name)}${dist('다중지능 1순위 분포', miC, a.mi?.ranks[0], p.name)}</div></div>`;
  }

  // ---------- 직무 적합도 (카드 크기 통일용) ----------
  function fitCard(p) {
    if (window.NCS_MODE) return window.NCS_FIT ? window.NCS_FIT.card(p) : '';
    return `<div class="card"><h3>직무 적합도 ${document.body.classList.contains('real') ? '' : '<span class="badge demo">가상 산식</span>'}</h3>${fitList(p)}
      <div class="note">직무별 맞춤 등급 데이터(적합_직무명 열)가 입력되면 표시됩니다.</div></div>`;
  }

  // ---------- 조립 ----------
  window.overallView = function (p) {
    return `<div class="ov-top ${window.NCS_MODE ? 'n-one' : ''}">${summaryTable(p)}${window.NCS_MODE ? '' : insights(p)}</div>
      <div class="ov-sec"><h2>검사별 시각화</h2>
      <div class="grid ov-uni">${enneaCard(p)}${mbtiCard(p)}${discCard(p)}${strengthCard(p)}${miCard(p)}${fitCard(p)}</div></div>
      ${distributions(p)}`;
  };
  if (typeof renderProfile === 'function') renderProfile();
})();
