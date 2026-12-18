// ===== 인재 비교판 (최대 4명) =====
// app.js 의 PEOPLE, ASSESSMENTS, radar, COLORS, MI_AXES, ENNEA_INFO, STRENGTH_DOMAIN 등을 그대로 사용합니다.
// 인원별 색(COLORS)은 모든 섹션에서 동일합니다. 같은 값(유형·강점)을 가진 사람이 여럿이면 색을 반반 나눠 칠합니다.
(function () {
  const MAX = 4;
  let sel = [PEOPLE[0].id, PEOPLE[1].id];
  let jobSel = null, minFit = 0; // 직무 선별 상태 (화면을 다시 그려도 유지)
  const host = document.getElementById('view-compare');
  const ppl = () => sel.map(id => PEOPLE.find(p => p.id === id));
  const cols = n => `style="grid-template-columns:150px repeat(${n},1fr)"`;

  // 한 줄 = 라벨 + 인물별 셀
  const row = (label, cells, n) => `<div class="cmp-row" ${cols(n)}><div class="cmp-label">${label}</div>${cells.map(c => `<div class="cmp-cell">${c}</div>`).join('')}</div>`;
  const dot = i => `<i class="dot" style="background:${COLORS[i]}"></i>`;
  const cellBar = (v, i, best) => v == null ? '<span class="na">-</span>' :
    `<div class="cbar ${best ? 'best' : ''}"><div class="bar"><i style="width:${v}%;background:${COLORS[i]}"></i></div><b>${v}</b></div>`;
  const tip = t => `data-tip="${esc(t)}"`;
  const legend = P => `<div class="legend">${P.map((p, i) => `<span>${dot(i)}${esc(p.name)}</span>`).join('')}</div>`;
  // 여러 사람 색을 같은 비율로 나눠 칠하기 (반반)
  const splitBg = cs => cs.length === 1 ? cs[0] : `linear-gradient(90deg,${cs.map((c, i) => `${c} ${i * 100 / cs.length}% ${(i + 1) * 100 / cs.length}%`).join(',')})`;
  function sectionHead(t, sub) { return `<h3>${t} ${sub ? `<small>${sub}</small>` : ''}</h3>`; }

  function selector() {
    const avail = PEOPLE.filter(p => !sel.includes(p.id));
    return `<div class="card cmp-select"><div class="sel-chips">
      ${ppl().map((p, i) => `<span class="sel-chip" style="border-color:${COLORS[i]}">${dot(i)}<b>${esc(p.name)}</b><small>${esc(p.role)}</small><button data-rm="${p.id}" title="제외">×</button></span>`).join('')}
      ${sel.length < MAX ? `<select id="cmpAdd"><option value="">+ 인재 추가 (${sel.length}/${MAX})</option>${avail.map(p => `<option value="${p.id}">${esc(p.name)} · ${esc(p.dept)} · ${esc(p.role)}</option>`).join('')}</select>` : `<span class="note">최대 ${MAX}명까지 비교할 수 있습니다.</span>`}
      </div>${sel.length < 2 ? '<div class="note">2명 이상 선택하면 비교 결과가 표시됩니다.</div>' : ''}</div>`;
  }

  // ---------- 애니어그램: 9각 도형에 인원별 색 표시, 같은 번호는 원을 나눠 칠하고 이름 병기 ----------
  function pie(cx, cy, r, cs) {
    if (cs.length === 1) return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${cs[0]}"/>`;
    let a0 = -Math.PI / 2, s = '';
    cs.forEach(c => { const a1 = a0 + 2 * Math.PI / cs.length;
      s += `<path d="M${cx},${cy} L${(cx + r * Math.cos(a0)).toFixed(1)},${(cy + r * Math.sin(a0)).toFixed(1)} A${r},${r} 0 0 1 ${(cx + r * Math.cos(a1)).toFixed(1)},${(cy + r * Math.sin(a1)).toFixed(1)} Z" fill="${c}"/>`; a0 = a1; });
    return s;
  }
  function enneaDiagram(P) {
    const W = 560, H = 370, cx = 280, cy = 185, R = 112, ang = t => (-90 + 40 * (t % 9)) * Math.PI / 180;
    const pos = t => [cx + R * Math.cos(ang(t)), cy + R * Math.sin(ang(t))];
    const at = {}; P.forEach((p, i) => { const e = p.assessments.enneagram; if (e) (at[e.main] = at[e.main] || []).push(i); });
    const ln = (arr) => `<polyline points="${arr.concat([arr[0]]).map(t => pos(t).map(v => v.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="#c2c2c2"/>`;
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="애니어그램 비교"><circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="#e7e7e7"/>${ln([3, 6, 9])}${ln([1, 4, 2, 8, 5, 7])}`;
    for (let t = 1; t <= 9; t++) {
      const [x, y] = pos(t), idx = at[t] || [], c = Math.cos(ang(t)), sn = Math.sin(ang(t)), anchor = c > 0.3 ? 'start' : c < -0.3 ? 'end' : 'middle';
      const who = idx.map(i => P[i].name).join(', ');
      s += `<g ${tip(`${t}번 ${enneaName(t)} (${ENNEA_INFO[t].combo})${who ? ' — ' + who : ''}`)}>`;
      if (idx.length) s += `${pie(x, y, 21, idx.map(i => COLORS[i]))}<circle cx="${x}" cy="${y}" r="21" fill="none" stroke="#fff" stroke-width="2"/>`;
      else s += `<circle cx="${x}" cy="${y}" r="14" fill="#fff" stroke="#c2c2c2" stroke-width="2"/>`;
      s += `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-size="${idx.length ? 15 : 12}" font-weight="${idx.length ? 800 : 500}" fill="${idx.length ? '#fff' : '#666'}" ${idx.length ? 'stroke="rgba(0,0,0,.35)" stroke-width="2.5" paint-order="stroke"' : ''}>${t}</text>`;
      // 라벨: 유형 이름(회색) + 해당 인원 이름(● 색 점 + 이름)
      const lines = [{ txt: enneaName(t), gray: true }].concat(idx.map(i => ({ txt: P[i].name, col: COLORS[i] })));
      const rows = sn < -0.3 ? lines.slice().reverse() : lines, lx = cx + (R + 36) * Math.cos(ang(t)), ly0 = cy + (R + 36) * Math.sin(ang(t));
      const y0 = sn < -0.3 ? ly0 - (rows.length - 1) * 14 : sn > 0.3 ? ly0 : ly0 - (rows.length - 1) * 7;
      rows.forEach((r, k) => { s += `<text x="${lx.toFixed(1)}" y="${(y0 + k * 14).toFixed(1)}" text-anchor="${anchor}" dominant-baseline="central" font-size="${r.gray ? 10.5 : 12}" font-weight="${r.gray ? 400 : 700}" fill="${r.gray ? '#666' : '#191919'}">${r.gray ? '' : `<tspan fill="${r.col}">● </tspan>`}${esc(r.txt)}</text>`; });
      s += '</g>';
    }
    return s + '</svg>';
  }

  // ---------- MBTI 빙고판: 인원별 색 + 이름, 같은 유형은 칸을 나눠 칠함 ----------
  const MBTI_GRID = ['ISTJ', 'ISFJ', 'INFJ', 'INTJ', 'ISTP', 'ISFP', 'INFP', 'INTP', 'ESTP', 'ESFP', 'ENFP', 'ENTP', 'ESTJ', 'ESFJ', 'ENFJ', 'ENTJ'];
  function mbtiBoard(P) {
    return `<div class="bingo cmp-bingo">${MBTI_GRID.map(t => {
      const idx = P.map((p, i) => p.assessments.mbti?.type === t ? i : -1).filter(i => i >= 0);
      return `<div class="bg-cell ${idx.length ? 'on' : ''}" style="${idx.length ? `background:${splitBg(idx.map(i => COLORS[i]))}` : ''}" ${tip(t + (idx.length ? ' — ' + idx.map(i => P[i].name).join(', ') : ''))}>
        <span class="bt">${t}</span>${idx.length ? `<span class="bn">${idx.map(i => esc(P[i].name)).join('<br>')}</span>` : ''}</div>`; }).join('')}</div>`;
  }

  // ---------- 강점혁명 34칸: 인원별 색, 겹치면 반반 ----------
  function strengthBoard(P) {
    const tops = P.map(p => p.assessments.strengths?.top || []);
    return `<div class="st-grid">${['실행력', '영향력', '관계구축', '전략적 사고'].map(dm => {
      const items = Object.keys(STRENGTH_DOMAIN).filter(t => STRENGTH_DOMAIN[t] === dm);
      const used = items.filter(t => tops.some(x => x.includes(t))).length;
      return `<div class="st-dom"><div class="st-dh">${dm} <small>${used}/${items.length}</small></div><div class="st-tiles">${items.map(t => {
        const idx = tops.map((x, i) => x.includes(t) ? i : -1).filter(i => i >= 0);
        const info = idx.map(i => `${P[i].name} ${tops[i].indexOf(t) + 1}순위`).join(', ');
        return `<div class="st-tile ${idx.length ? 'on cmp' : ''}" style="${idx.length ? `background:${splitBg(idx.map(i => COLORS[i]))}` : ''}" ${tip(t + (info ? ' — ' + info : ''))}>${esc(t)}</div>`; }).join('')}</div></div>`; }).join('')}</div>`;
  }

  // ---------- 직무 적합도 선별 ----------
  function fitSelector(P, n, jobs) {
    if (window.NCS_MODE) return `<div class="fit-box"><div class="pending">NCS 모드에서는 개인 간 순위·선별을 제공하지 않습니다(진단별 독립 비교만 표시).</div></div>`;
    jobSel = (jobSel || []).filter(j => jobs.includes(j)); if (!jobSel.length) jobSel = [jobs[0]];
    const rs = P.map((p, i) => { const v = jobSel.map(j => p.jobFit?.[j]), ok = v.every(x => x != null);
      return { p, i, score: ok ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null, missing: jobSel.filter(j => p.jobFit?.[j] == null) }; });
    const ranked = rs.slice().sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
    const top = ranked[0].score, tops = top == null ? [] : ranked.filter(r => r.score === top);
    const pass = ranked.filter(r => r.score != null && r.score >= minFit), second = ranked.find(r => r.score != null && r.score < top);
    let rk = 0, prev = null;
    const rows = ranked.map((r, k) => { if (r.score != null && r.score !== prev) { rk = k + 1; prev = r.score; } return { ...r, rank: r.score == null ? null : rk, ok: r.score != null && r.score >= minFit }; });
    const banner = top == null ? '<div class="fit-pick none">선택한 직무의 적합도 데이터가 있는 인원이 없습니다.</div>'
      : !pass.length ? `<div class="fit-pick none">기준(${minFit}%) 이상인 인원이 없습니다. 최고 점수는 ${top}% (${tops.map(r => esc(r.p.name)).join(', ')})입니다.</div>`
      : `<div class="fit-pick"><small>선택한 직무 기준 가장 부합</small><b>${tops.map(r => `${dot(r.i)}${esc(r.p.name)}`).join(' · ')}</b><span>${top}%${tops.length > 1 ? ' · 공동 1위' : second ? ` · 다음 순위와 ${top - second.score}%p 차이` : ''}${tops.some(r => !r.ok) ? '' : ''}</span></div>`;
    return `<div class="fit-box"><div class="fit-ctl">
        <div class="fit-jobs"><span class="lbl">직무 선택 <small>(여러 개 선택 시 평균)</small></span>${jobs.map(j => `<button class="fit-job ${jobSel.includes(j) ? 'on' : ''}" data-job="${esc(j)}" ${tip(`${P.filter(p => p.jobFit?.[j] != null).length}/${n}명 데이터`)}>${esc(j)}</button>`).join('')}</div>
        <label class="fit-min">최소 적합도 기준 <input type="number" id="fitMin" min="0" max="100" step="5" value="${minFit}"> %</label></div>
      ${banner}
      <div class="fit-rank">${rows.map(r => `<div class="fr-row ${r.rank === 1 ? 'first' : ''}"><span class="fr-no">${r.rank ? r.rank : '-'}</span><span class="fr-nm">${dot(r.i)}${esc(r.p.name)}</span>
        <div class="fr-bar">${r.score == null ? '<span class="na">데이터 없음' + (r.missing.length ? ' (' + r.missing.map(esc).join(', ') + ')' : '') + '</span>' : `<div class="bar"><i style="width:${r.score}%;background:${COLORS[r.i]}"></i>${minFit > 0 ? `<u style="left:${minFit}%"></u>` : ''}</div>`}</div>
        <b class="fr-sc">${r.score == null ? '' : r.score + '%'}</b>${r.score == null ? '<em class="st na2">-</em>' : `<em class="st ${r.ok ? 'ok' : 'no'}">${r.ok ? '기준 충족' : '기준 미달'}</em>`}</div>`).join('')}</div>
      <div class="note">직무별 적합도 점수 기준의 참고용 선별입니다. 최종 판단은 사람이 합니다.</div></div>`;
  }

  function render() {
    const P = ppl(), n = P.length;
    let h = selector();
    if (n >= 2) {
      // 기본 정보
      h += `<div class="card">${sectionHead('기본 정보')}
        <div class="cmp-row head" ${cols(n)}><div></div>${P.map((p, i) => `<div class="cmp-cell pcol" style="border-top:3px solid ${COLORS[i]}">${avatar(p, 'sm')}<b>${esc(p.name)}</b><span class="pg">${esc(p.grade)}</span><small>${esc(p.dept)} · ${esc(p.team)}</small></div>`).join('')}</div>
        ${row('현재 직무', P.map(p => esc(p.role)), n)}${row('재직기간', P.map(p => esc(p.tenure)), n)}</div>`;

      // 애니어그램
      const same = {}; P.forEach(p => { const e = p.assessments.enneagram; if (e) (same[e.main] = same[e.main] || []).push(p.name); });
      const sameTxt = Object.entries(same).filter(([, v]) => v.length > 1).map(([t, v]) => `${t}번 ${enneaName(t)}: ${v.map(esc).join(', ')}`);
      h += `<div class="card">${sectionHead('애니어그램', '인원별 색 · 같은 번호는 원을 나눠 칠함')}
        <div class="cmp-two"><div>${enneaDiagram(P)}${legend(P)}</div><div>
        ${row('유형', P.map(p => { const e = p.assessments.enneagram; return e ? `<b>${e.main}</b> <small>${esc(enneaName(e.main))} (${ENNEA_INFO[e.main].combo})</small>` : '-'; }), n).replace(cols(n), `style="grid-template-columns:90px repeat(${n},1fr)"`)}
        ${row('설문 차수', P.map(p => p.assessments.enneagram?.round ? p.assessments.enneagram.round + '차' : '-'), n).replace(cols(n), `style="grid-template-columns:90px repeat(${n},1fr)"`)}
        <div class="note">${sameTxt.length ? '같은 유형 — <b>' + sameTxt.join(' / ') + '</b>' : '같은 번호를 가진 인원은 없습니다.'}</div></div></div></div>`;

      // MBTI
      const sameM = {}; P.forEach(p => { const t = p.assessments.mbti?.type; if (t) (sameM[t] = sameM[t] || []).push(p.name); });
      const sameMTxt = Object.entries(sameM).filter(([, v]) => v.length > 1).map(([t, v]) => `${t}: ${v.map(esc).join(', ')}`);
      h += `<div class="card">${sectionHead('MBTI 빙고판', '인원별 색 · 같은 유형은 칸을 나눠 칠함')}
        <div class="cmp-two"><div>${mbtiBoard(P)}${legend(P)}</div><div>
        ${row('MBTI', P.map(p => p.assessments.mbti ? `<span class="big-type sm">${esc(p.assessments.mbti.type)}</span>` : '-'), n).replace(cols(n), `style="grid-template-columns:90px repeat(${n},1fr)"`)}
        ${MBTI_AXES.map(([l, r, t, ln, rn]) => row(`${t}<small> ${l}/${r}</small>`, P.map(p => { const m = p.assessments.mbti, v = m?.axes[l + r]; return v == null ? '-' : m.assumed ? `<span class="pole">${v >= 50 ? l : r}</span>` : `<span class="pole">${v >= 50 ? ln + ' ' + v : rn + ' ' + (100 - v)}%</span>`; }), n).replace(cols(n), `style="grid-template-columns:90px repeat(${n},1fr)"`)).join('')}
        <div class="note">${sameMTxt.length ? '같은 유형 — <b>' + sameMTxt.join(' / ') + '</b>' : '같은 유형을 가진 인원은 없습니다.'}${P.some(p => p.assessments.mbti?.assumed) ? '<br><span class="warn-t">일부 인원은 선호 비율이 미입력이라 방향만 표시했습니다.</span>' : ''}</div></div></div></div>`;

      // DISC (현재 방식 유지)
      h += `<div class="card">${sectionHead('DISC 행동유형', '유형별 최고점 강조')}
        ${row('주 스타일', P.map(p => p.assessments.disc ? `<span class="big-type sm">${esc(discStyle(p.assessments.disc.scores))}</span> <small>${esc(discStyle(p.assessments.disc.scores).split('').map(l => DISC[l].name).join('·'))}</small>` : '-'), n)}
        ${DISC_KEYS.map(k => { const vs = P.map(p => p.assessments.disc?.scores[k] ?? null); const mx = Math.max(...vs.filter(v => v != null));
          return row(`${k} <small>${DISC[k].name}</small>`, vs.map((v, i) => cellBar(v, i, v === mx)), n); }).join('')}</div>`;

      // 강점혁명
      const tops = P.map(p => p.assessments.strengths?.top || []);
      const allT = [...new Set(tops.flat())], sharedT = allT.filter(t => tops.filter(x => x.includes(t)).length >= 2);
      const common = allT.filter(t => tops.every(x => x.includes(t)));
      h += `<div class="card">${sectionHead('강점혁명 34', '인원별 색 · 겹치는 강점은 반반 · 회색 = 해당 없음')}
        ${strengthBoard(P)}${legend(P)}
        <div class="note">${sharedT.length ? '겹치는 강점 — ' + sharedT.map(t => `<b>${esc(t)}</b> (${P.filter((p, i) => tops[i].includes(t)).map(p => esc(p.name)).join(', ')})`).join(' / ') : '겹치는 강점이 없습니다.'}${common.length && n > 2 ? `<br>전원 공통: <b>${common.map(esc).join(', ')}</b>` : ''}</div>
        <details class="up-help"><summary>순위표로 보기</summary>
        ${[0, 1, 2, 3, 4].map(k => row(`${k + 1}위`, tops.map(x => { const t = x[k]; if (!t) return '-'; return `<span class="tag ${sharedT.includes(t) ? 'shared' : ''}">${esc(t)}</span><small class="dm">${esc(STRENGTH_DOMAIN[t] || '기타')}</small>`; }), n)).join('')}</details></div>`;

      // 다중지능
      const hasMi = P.every(p => p.assessments.mi);
      h += `<div class="grid" style="grid-template-columns:minmax(280px,1fr) 1.6fr"><div class="card">${sectionHead('다중지능 겹쳐보기')}
        ${hasMi ? radar(MI_AXES, P.map((p, i) => ({ values: miScores(p.assessments.mi), color: COLORS[i] })), 320) : '<div class="pending">검사 데이터 없는 인원이 있습니다.</div>'}
        ${legend(P)}</div>
        <div class="card">${sectionHead('영역별 순위', '영역별 가장 높은 순위 강조')}
        ${MI_AXES.map((ax, k) => { const rs = P.map(p => p.assessments.mi ? miRank(p.assessments.mi, ax) : null); const mn = Math.min(...rs.filter(v => v != null));
          return row(ax, rs.map((r, i) => r == null ? '<span class="na">-</span>' : `<div class="cbar ${r === mn ? 'best' : ''}"><div class="bar"><i style="width:${miScore(r)}%;background:${COLORS[i]}"></i></div><b>${r}위</b></div>`), n); }).join('')}</div></div>`;

      // 직무 적합도 + 선별
      const jobs = [...new Set(P.flatMap(p => Object.keys(p.jobFit || {})))];
      jobs.sort((a, b) => P.filter(p => p.jobFit?.[b] != null).length - P.filter(p => p.jobFit?.[a] != null).length);
      h += window.NCS_FIT ? NCS_FIT.compareCard(P, COLORS) : `<div class="card">${sectionHead('직무 적합도 선별', document.body.classList.contains('real') ? '' : '<span class="badge demo">가상 산식</span>')}
        ${jobs.length ? fitSelector(P, n, jobs) + '<h3 style="margin-top:18px">직무별 점수 비교</h3>' + jobs.map(j => { const vs = P.map(p => p.jobFit?.[j] ?? null); const mx = Math.max(...vs.filter(v => v != null));
          return row(esc(j), vs.map((v, i) => cellBar(v, i, v === mx && vs.filter(x => x != null).length > 1)), n); }).join('') + '<div class="note">"-"는 해당 직무 기준 데이터가 없는 경우입니다.</div>'
        : '<div class="pending">직무 적합도 데이터(적합_직무명 열) 입력 대기 중</div>'}</div>`;

      h += `<div class="note">진단 결과는 참고 자료이며 채용·평가·배치의 단독 근거로 사용하지 않습니다. 최종 판단은 사람이 합니다.</div>`;
    }
    host.innerHTML = h;
    host.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { sel = sel.filter(x => x !== b.dataset.rm); render(); });
    const add = host.querySelector('#cmpAdd');
    if (add) add.onchange = () => { if (add.value && sel.length < MAX) { sel.push(add.value); render(); } };
    host.querySelectorAll('[data-job]').forEach(b => b.onclick = () => { const j = b.dataset.job;
      jobSel = jobSel.includes(j) ? (jobSel.length > 1 ? jobSel.filter(x => x !== j) : jobSel) : jobSel.concat(j); render(); });
    host.querySelectorAll('[data-ncsjob]').forEach(s => s.onchange = () => { NCS_FIT.job = s.value; render(); });
    const fm = host.querySelector('#fitMin');
    if (fm) fm.onchange = () => { minFit = Math.max(0, Math.min(100, Number(fm.value) || 0)); render(); };
  }
  window.compareReset = () => { sel = PEOPLE.slice(0, 2).map(p => p.id); jobSel = null; render(); };
  render();
})();
