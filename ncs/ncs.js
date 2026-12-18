// ===== NCS 24직군 × 5진단 프로파일 · 직무 적합도 (v0.2) =====
// 기존 대시보드(ncs.html) 안의 "NCS 직군 · 적합도" 작업공간. 데이터: ncs/data/*.json (번들: ncs-data.js)
// 원칙: 매핑은 가설 / 진단은 독립 병렬 표시(합산·개인 순위·자동 판정 금지) / 미입력은 0이 아니라 '미산정'
//       개인 점수는 메모리에만(저장·전송 없음) / 편집 데이터는 내보내기 또는 브라우저 임시 저장소(IndexedDB)
(function () {
  'use strict';
  const D = window.NCS_DATA;
  const root = document.getElementById('ws-ncs');
  if (!D || !root) return;

  // ---------- 상수 ----------
  const MODELS = ['MBTI', '에니어그램', '강점혁명', 'DISC', '다중지능'];
  const MODEL_N = { MBTI: 16, 에니어그램: 9, 강점혁명: 10, DISC: 4, 다중지능: 9 };
  const SRC_TYPES = ['NCS 능력단위', 'NCS 직무기술서', 'O*NET', '한국직업정보', '학술문헌', '진단 제조사 자료', '현업 인터뷰', '기타'];
  const REV_ST = ['미검토', '검토 중', '수정 필요', '전문가 검토 완료', '실증 검증 완료'];
  const REV_DONE = ['전문가 검토 완료', '실증 검증 완료'];
  const RESULTS = ['유지', '수정', '삭제', '보류'];
  const FIXED_NOTE = '순위는 직군 업무 특성과 진단 특성 간 이론적 연관성이며 개인의 능력·성과·적격성이 아닙니다.';
  const MODE_LABEL = { manager: '인사 담당자', rater: '현업 평가자', viewer: '열람자' };
  const TABS = [
    ['summary', '통합요약', ['manager', 'rater', 'viewer']], ['job', '직군 상세', ['manager', 'rater', 'viewer']],
    ['tasks', '업무 채점', ['manager', 'rater']], ['evidence', '근거 관리', ['manager']], ['review', '검토 기록', ['manager']],
    ['profile', '진단 프로파일 비교', ['manager', 'rater']], ['fit', '적합도 산정', ['manager']],
    ['plan', '보완과제·검증계획', ['manager', 'rater']], ['guard', '가드레일·도움말', ['manager', 'rater', 'viewer']]
  ];

  // ---------- 유틸 ----------
  const clone = o => JSON.parse(JSON.stringify(o));
  const avg = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : null;
  const f1 = v => v == null ? '미산정' : (Math.round(v * 10) / 10).toFixed(1);
  const f2 = v => v == null ? '미산정' : (Math.round(v * 100) / 100).toFixed(2);
  const pct0 = v => Math.round(v * 100) + '%';
  const today = () => new Date().toISOString().slice(0, 10);
  const nowStr = () => new Date().toISOString().replace('T', ' ').slice(0, 16);
  const num = v => { if (v === '' || v == null) return null; const n = Number(v); return isFinite(n) ? n : null; };
  const na = '<span class="na">미산정</span>';
  const opt = (arr, cur, blank) => (blank ? `<option value="">${blank}</option>` : '') + arr.map(x => `<option ${x === cur ? 'selected' : ''}>${esc(x)}</option>`).join('');
  const $ = s => root.querySelector(s);

  // ---------- 데이터 색인 ----------
  const JOB = Object.fromEntries(D.job_groups.map(j => [j.job_id, j]));
  const EL = {}; D.assessment_elements.forEach(e => EL[e.model_id + '|' + e.element_code] = e);
  const DISCP = Object.fromEntries(D.disc_profiles.map(d => [d.job_id, d]));
  const MAPK = {}; D.mappings.forEach(m => (MAPK[m.job_id + '|' + m.model_id] = MAPK[m.job_id + '|' + m.model_id] || []).push(m));
  const ELS = model => D.assessment_elements.filter(e => e.model_id === model);

  // ---------- 무결성 검사 (validate_data.py 와 동일 항목) ----------
  function integrity() {
    const errs = [], chk = (c, m) => { if (!c) errs.push(m); };
    chk(D.job_groups.length === 24, '직군 24개 아님');
    chk(D.job_groups.reduce((s, j) => s + j.task_count, 0) === 263, '연결 업무 수 합계 263 아님');
    chk(D.assessment_elements.length === 72, '진단요소 72개 아님');
    chk(new Set(D.assessment_elements.map(e => e.model_id + e.element_code)).size === 72, '진단요소 중복');
    chk(D.mappings.length === 1152, '매핑 1,152행 아님');
    D.job_groups.forEach(j => MODELS.forEach(m => {
      const rows = MAPK[j.job_id + '|' + m] || [], n = MODEL_N[m];
      chk(rows.length === n, `${j.job_id} ${m} 순위 수 ${rows.length} (기대 ${n})`);
      chk(JSON.stringify(rows.map(r => r.rank).sort((a, b) => a - b)) === JSON.stringify([...Array(n)].map((_, i) => i + 1)), `${j.job_id} ${m} 순위 결측/중복`);
      chk(new Set(rows.map(r => r.element_code)).size === rows.length, `${j.job_id} ${m} 요소 중복`);
      chk(!!D.mapping_rationales[j.job_id + '|' + m], `${j.job_id}|${m} 근거 없음`);
    }));
    D.mappings.forEach(m => chk(!!EL[m.model_id + '|' + m.element_code], `미등록 요소 ${m.element_code}`));
    D.disc_profiles.forEach(d => chk(Math.abs(d.D + d.I + d.S + d.C - 1) < 1e-9, `${d.job_id} DISC 합계 1 아님`));
    const fw = D.fit_framework;
    chk(fw.components.reduce((s, c) => s + c.weight_pct, 0) === 100, '적합도 가중치 합 100 아님');
    chk(fw.components.find(c => c.id === 'trait_reference').weight_pct <= fw.rules.trait_reference_max_weight_pct, '성향진단 가중치 상한 초과');
    chk(D.review_records.length === 120 && D.evidence.length === 120, '검토기록/근거 120건 아님');
    return errs;
  }
  const INTEG = integrity();

  // ---------- 편집 가능한 상태 (내보내기 / IndexedDB 임시 저장 대상. 개인 점수는 포함하지 않음) ----------
  const fresh = () => ({ tasks: [], evidence: clone(D.evidence), reviews: clone(D.review_records), improvement: clone(D.improvement_tasks), validation: clone(D.validation_plan),
    guardrails: clone(D.guardrails), jobNotes: {}, rankOv: {}, fw: clone(D.fit_framework), audit: [] });
  let E = fresh();
  const S = { mode: 'manager', tab: 'summary', job: 'J05', taskJob: 'ALL', evJob: 'ALL', evModel: 'ALL', rvJob: 'ALL', rvModel: 'ALL', rankEdit: null, fit: null, tmsg: '', prof: null, personal: { fit: {}, name: '' } };
  const audit = (what, reason, by) => E.audit.unshift({ at: nowStr(), by: by || MODE_LABEL[S.mode], what, reason: reason || '' });

  // ---------- IndexedDB 임시 저장 ----------
  const IDB = 'hemily-ncs', STORE = 'edits';
  const idbOpen = () => new Promise((res, rej) => { const r = indexedDB.open(IDB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const idbPut = async v => { try { const db = await idbOpen(); db.transaction(STORE, 'readwrite').objectStore(STORE).put(v, 'main'); } catch (e) { } };
  const idbGet = async () => { try { const db = await idbOpen(); return await new Promise(res => { const q = db.transaction(STORE).objectStore(STORE).get('main'); q.onsuccess = () => res(q.result); q.onerror = () => res(null); }); } catch (e) { return null; } };
  const idbClear = async () => { try { const db = await idbOpen(); db.transaction(STORE, 'readwrite').objectStore(STORE).clear(); } catch (e) { } };
  let saveT = null; const save = () => { clearTimeout(saveT); saveT = setTimeout(() => idbPut(clone(E)), 400); };

  // ---------- 매핑 조회 (순위 수정 이력 반영) ----------
  function ranked(job, model) {
    const key = job + '|' + model, ov = E.rankOv[key], R = D.rank_scores;
    const list = (MAPK[key] || []).map(m => ({ code: m.element_code, rank: ov ? ov.ranks[m.element_code] : m.rank, w0: m.weight }));
    list.sort((a, b) => a.rank - b.rank);
    list.forEach(x => { const e = EL[model + '|' + x.code]; x.name = e.name; x.ext = e.extended_model; x.def = e.definition; x.domain = e.domain;
      x.weight = model === '강점혁명' ? R.strengths_top10_weight[x.rank] : model === '다중지능' ? R.mi_weight[x.rank] : model === 'DISC' ? x.w0 : null; });
    return { list, version: ov ? ov.version : 'v0.1' };
  }

  // ---------- 업무 채점 계산 (SPEC §5.3) ----------
  const range = a => Math.max(...a) - Math.min(...a);
  function taskCalc(t) {
    const imps = t.raters.map(r => r.importance).filter(v => v != null), frs = t.raters.map(r => r.frequency).filter(v => v != null);
    const both = t.raters.filter(r => r.importance != null && r.frequency != null);
    const ia = avg(imps), fa = avg(frs);
    const dev = both.length >= 3 ? Math.max(range(both.map(r => r.importance)), range(both.map(r => r.frequency))) : null;
    return { impAvg: ia, frAvg: fa, core: ia != null && fa != null ? ia * fa : null, dev, need: dev != null && dev >= 2, nRaters: both.length };
  }
  function jobAgg(id) {
    const j = JOB[id], calc = E.tasks.filter(t => t.job_id === id).map(taskCalc), scored = calc.filter(c => c.nRaters >= 3).length;
    const state = !j.data_sufficient ? '자료 부족(업무 5건 미만)' : scored < j.task_count ? '채점 미완료' : '채점 완료';
    return { n: calc.length, scored, rate: j.task_count ? scored / j.task_count : 0, coreAvg: avg(calc.map(c => c.core).filter(v => v != null)), need: calc.filter(c => c.need).length, state, ok: state === '채점 완료' };
  }

  // ---------- 상태 배지 (SPEC §5.1) ----------
  function jobBadge(id) {
    const ev = E.evidence.filter(e => e.job_id === id), withSrc = ev.filter(e => e.source_type).length;
    const done = E.reviews.filter(r => r.job_id === id).every(r => REV_DONE.includes(r.review_status));
    if (withSrc === 0) return ['hypo', '가설'];
    if (withSrc === ev.length && ev.every(e => e.evidence_level) && done) return ['ok', '검증됨(내용 타당도)'];
    return ['review', '검토중'];
  }
  const bdg = ([k, t]) => k === 'hypo' ? '' : `<span class="n-bdg ${k}">${t}</span>`;
  const lowData = id => !JOB[id].data_sufficient;

  // ---------- 적합도 산정 (SPEC §7) ----------
  function fitCalc(jobId, scores, fw) {
    const comps = fw.components, entered = comps.filter(c => scores[c.id] != null);
    const sumW = entered.reduce((s, c) => s + c.weight_pct, 0);
    const contrib = entered.map(c => ({ c, v: scores[c.id], k: scores[c.id] * c.weight_pct / 100 }));
    const total = sumW > 0 ? contrib.reduce((s, x) => s + x.k, 0) / sumW * 100 : null;
    const reasons = [], agg = jobAgg(jobId);
    if (entered.length && entered.every(c => c.id === 'trait_reference')) reasons.push('성향·강점 진단 단독 입력');
    const miss = comps.filter(c => c.required && scores[c.id] == null);
    if (miss.length) reasons.push('필수 항목 누락(' + miss.map(c => c.name).join(', ') + ')');
    const nA = entered.filter(c => c.evidence_level === 'A').length;
    if (nA < fw.rules.min_level_A_inputs) reasons.push(`직무 근접 근거(수준 A) ${nA}개 입력 — 2개 미만`);
    if (!agg.ok) reasons.push(`직군 업무 채점 미완료·자료 부족(${agg.state})`);
    const bands = fw.bands.slice().sort((a, b) => b.min - a.min);
    const band = reasons.length ? null : bands.find(b => total >= b.min).label;
    return { contrib, sumW, total, reasons, band, blocked: reasons.length > 0 };
  }

  // ---------- 진단별 개인 비교 계산 (SPEC §6) ----------
  const discSim = (p, jobId) => { const j = DISCP[jobId], sum = ['D', 'I', 'S', 'C'].reduce((s, k) => s + (p[k] ?? 0), 0);
    if (['D', 'I', 'S', 'C'].some(k => p[k] == null)) return { err: 'D·I·S·C 4개를 모두 입력하세요' };
    if (Math.abs(sum - 100) > 1e-9) return { err: `입력 합계가 100이 아니므로 계산하지 않습니다 (현재 ${f1(sum)})` };
    return { v: 100 - ['D', 'I', 'S', 'C'].reduce((s, k) => s + Math.abs(p[k] - j[k] * 100), 0) / 2 }; };
  const weighted = (items, scores, ids, wOf) => { // 입력 누락 시 미산정
    const use = items.filter(x => ids(x)); if (!use.length) return { err: '대상 없음' };
    const missing = use.filter(x => scores[x.code] == null);
    if (missing.length) return { err: `미입력 ${missing.length}개 — 전체 입력 시 계산 (0으로 보지 않음)` };
    const sw = use.reduce((s, x) => s + wOf(x), 0);
    return { v: use.reduce((s, x) => s + scores[x.code] * wOf(x), 0) / sw, rows: use }; };

  // ---------- CSV ----------
  function parseCSV(text) {
    text = text.replace(/^﻿/, ''); const rows = []; let r = [], c = '', q = false;
    for (let i = 0; i < text.length; i++) { const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; }
      else if (ch === '"') q = true; else if (ch === ',') { r.push(c); c = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; r.push(c); rows.push(r); r = []; c = ''; } else c += ch; }
    if (c !== '' || r.length) { r.push(c); rows.push(r); }
    return rows.filter(x => x.some(v => v.trim() !== ''));
  }
  const csvCell = v => { v = v == null ? '' : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const toCSV = rows => '﻿' + rows.map(r => r.map(csvCell).join(',')).join('\r\n');
  const decode = buf => { try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { return new TextDecoder('euc-kr').decode(buf); } };
  function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); URL.revokeObjectURL(a.href); }
  const TASK_HEAD = ['업무ID', '직군코드', '직군명', '업무명', '중요도A', '중요도B', '중요도C', '빈도A', '빈도B', '빈도C', '지식', '기술', '태도', '근거 출처'];
  const taskRow = t => [t.task_id, t.job_id, JOB[t.job_id]?.job_name, t.task_name, ...[0, 1, 2].map(i => t.raters[i]?.importance), ...[0, 1, 2].map(i => t.raters[i]?.frequency), t.knowledge, t.skill, t.attitude, t.source];

  // ====================== 화면 ======================
  const can = what => ({ tasks: ['manager', 'rater'], plan: ['manager'], evidence: ['manager'], review: ['manager'], fit: ['manager'], note: ['manager', 'rater'] }[what] || []).includes(S.mode);
  const dis = ok => ok ? '' : 'disabled';
  const jobOpts = (cur, all) => (all ? `<option value="ALL" ${cur === 'ALL' ? 'selected' : ''}>전체 직군</option>` : '') + D.job_groups.map(j => `<option value="${j.job_id}" ${cur === j.job_id ? 'selected' : ''}>${j.job_id} ${esc(j.job_name)}</option>`).join('');
  const banner = () => `<div class="n-banner" role="alert"><b>참고 정보</b> · 직무 적합도·능력 평가가 아님 · 인사 결정 자동 판단 금지</div>`;

  // ----- 5.1 통합요약 -----
  function vSummary() {
    const evRate = E.evidence.filter(e => e.source_type).length / 120, rvRate = E.reviews.filter(r => REV_DONE.includes(r.review_status)).length / 120;
    const scoredSum = D.job_groups.reduce((s, j) => s + Math.min(jobAgg(j.job_id).scored, j.task_count), 0), tRate = scoredSum / 263;
    const impDone = E.improvement.filter(x => x['상태'] === '완료').length, impOpenHigh = E.improvement.filter(x => x['우선순위'] === '상' && x['상태'] !== '완료').length;
    const top = (id, m, n) => ranked(id, m).list.slice(0, n).map(x => esc(x.name.replace(/^\d유형 /, ''))).join(', ');
    const card = (t, v, s) => `<div class="n-card"><small>${t}</small><b>${v}</b><span>${s}</span></div>`;
    return `<div class="n-cards">${card('근거 출처 기재율', pct0(evRate), `${E.evidence.filter(e => e.source_type).length} / 120건`)}${card('검토 완료율', pct0(rvRate), `${E.reviews.filter(r => REV_DONE.includes(r.review_status)).length} / 120건`)}
      ${card('업무 채점 완료율', pct0(tRate), `${scoredSum} / 263건 (평가자 3인 이상)`)}${card('보완과제 진행률', pct0(impDone / E.improvement.length), `우선순위 "상" 미완료 ${impOpenHigh}건`)}</div>
      <div class="card"><h3>24개 직군 통합요약 <small>진단별 상위 항목 · 순위는 합산하지 않고 진단별로 독립 표시</small></h3>
      <div class="n-scroll"><table class="ov-table n-table"><tr><th scope="col">직군</th><th scope="col">업무</th><th scope="col">MBTI TOP3</th><th scope="col">에니어그램 TOP3</th><th scope="col">강점 TOP5</th><th scope="col">DISC TOP2</th><th scope="col">다중지능 TOP3</th><th scope="col">상태</th></tr>
      ${D.job_groups.map(j => { const g = lowData(j.job_id) ? 'n-gray' : '';
        return `<tr class="${g}"><td class="k"><a href="#" data-act="openJob" data-id="${j.job_id}">${j.job_id} ${esc(j.job_name)}</a></td><td class="r">${j.task_count}</td><td>${top(j.job_id, 'MBTI', 3)}</td><td>${top(j.job_id, '에니어그램', 3)}</td><td>${top(j.job_id, '강점혁명', 5)}</td><td>${top(j.job_id, 'DISC', 2)}</td><td>${top(j.job_id, '다중지능', 3)}</td>
          <td>${bdg(jobBadge(j.job_id))}${lowData(j.job_id) ? ' <span class="n-bdg low">자료 부족</span>' : ''}</td></tr>`; }).join('')}</table></div>
      <div class="note">${FIXED_NOTE} 업무 5건 미만 직군은 회색(순위 비강조)으로 표시합니다.</div></div>`;
  }

  // ----- 5.2 직군 상세 -----
  function vJob() {
    const j = JOB[S.job], agg = jobAgg(j.job_id), b = jobBadge(j.job_id);
    const panel = m => { const { list, version } = ranked(j.job_id, m), rat = D.mapping_rationales[j.job_id + '|' + m], ev = E.evidence.find(e => e.job_id === j.job_id && e.model_id === m), rv = E.reviews.find(r => r.job_id === j.job_id && r.model_id === m);
      const body = list.map(x => `<li class="${x.ext ? 'ext' : ''}"><i>${x.rank}</i><span>${esc(x.name)}${x.ext ? ' <em>확장 모델</em>' : ''}</span>${m === 'DISC' ? `<b>${Math.round(DISCP[j.job_id][x.code] * 100)}%</b>` : x.weight != null ? `<b>${x.weight.toFixed(2)}</b>` : ''}</li>`).join('');
      return `<div class="n-panel ${lowData(j.job_id) ? 'n-gray' : ''}"><h4>${m} <small>${MODEL_N[m]}개 중 ${list.length}</small></h4><div class="n-ver">${bdg(b)} <span class="n-bdg ver">${version}</span></div>
        <ol class="n-rank">${body}</ol>${m === 'DISC' ? '<div class="note warn-t">비중은 가정값 기반입니다.</div>' : m === '강점혁명' || m === '다중지능' ? '<div class="note">오른쪽 숫자: 순위별 가중치</div>' : ''}
        <div class="n-rat"><b>판단 근거</b><p>${esc(rv?.revised || rat.rationale)}</p>${rv?.revised ? `<small>수정 근거 반영 (원문: ${esc(rat.rationale)})</small>` : ''}</div>
        <div class="n-src">${ev?.source_type ? `<span class="n-bdg ok">근거 수준 ${esc(ev.evidence_level || '미기재')}</span> ${esc(ev.source_type)} · ${esc(ev.source_name || '')}` : `<span class="n-bdg block">출처 없음</span> <small>${esc(rat.source)}</small>`}</div></div>`; };
    return `<div class="card n-jobhead"><div><label class="n-lbl" for="nJobSel">직군</label><select id="nJobSel" data-chg="pickJob">${jobOpts(S.job)}</select></div>
      <div><h3 style="margin:0">${j.job_id} ${esc(j.job_name)} ${bdg(b)} ${lowData(j.job_id) ? '<span class="n-bdg low">자료 부족</span>' : ''}</h3><div class="note" style="margin-top:4px">${esc(j.main_tasks)} · 연결 업무 ${j.task_count}건 · NCS 코드 ${j.ncs_code || '미확인'}${j.ncs_name_verified ? '' : ' (직군명 공식 대조 전)'}</div></div></div>
      <div class="n-panels">${MODELS.map(panel).join('')}</div>
      <div class="n-interp">${FIXED_NOTE}</div>
      <div class="grid" style="grid-template-columns:1fr 1fr;margin-top:14px"><div class="card"><h3>업무 채점 현황 <a class="n-link" href="#" data-act="goTasks" data-id="${j.job_id}">업무 채점으로 이동 →</a></h3>
        <div class="kv"><span>채점 업무 수 (3인 이상)</span><span>${agg.scored} / ${j.task_count}건 (${pct0(agg.rate)})</span></div><div class="kv"><span>핵심도 평균</span><span>${f2(agg.coreAvg)}</span></div><div class="kv"><span>협의 필요</span><span>${agg.need}건</span></div><div class="kv"><span>판단 가능 여부</span><span><b>${agg.state}</b></span></div></div>
        <div class="card"><h3>직군 검토 의견 <small>${can('note') ? '' : '열람 전용'}</small></h3><textarea class="n-in n-ta" data-chg="note" data-id="${j.job_id}" ${dis(can('note'))} placeholder="이 직군 매핑에 대한 검토 의견을 입력하세요">${esc(E.jobNotes[j.job_id] || '')}</textarea></div></div>`;
  }

  // ----- 5.3 업무 채점 -----
  function vTasks() {
    const rows = E.tasks.map((t, i) => ({ t, i })).filter(x => S.taskJob === 'ALL' || x.t.job_id === S.taskJob), ed = can('tasks');
    const sel = (t, i, k, f, r) => `<input class="n-in n-n" type="number" min="1" max="5" step="1" value="${t.raters[r][f] ?? ''}" data-chg="taskR" data-i="${i}" data-r="${r}" data-f="${f}" aria-label="${f === 'importance' ? '중요도' : '빈도'} ${'ABC'[r]}" ${dis(ed)}>`;
    const aggs = (S.taskJob === 'ALL' ? D.job_groups.filter(j => E.tasks.some(t => t.job_id === j.job_id)) : [JOB[S.taskJob]]);
    return `<div class="card"><h3>업무 채점 <small>중요도·빈도 1~5 정수 · 핵심도 = 중요도 평균 × 빈도 평균 · 평가자 편차 ≥ 2 → 협의 필요 (3인 미만은 편차 보류)</small></h3>
      <div class="n-tools2"><select data-chg="taskJob" aria-label="직군 필터">${jobOpts(S.taskJob, true)}</select>
      <button class="btn" data-act="addTask" ${dis(ed)}>+ 업무 추가</button><label class="btn">CSV 업로드<input type="file" accept=".csv" hidden data-chg="taskUp" ${dis(ed)}></label>
      <button class="btn" data-act="taskCsv">내보내기 CSV</button><button class="btn" data-act="taskJson">내보내기 JSON</button><button class="btn" data-act="taskTpl">업로드 양식</button><button class="btn" data-act="taskSample" ${dis(ed)}>샘플 업무 불러오기(테스트용)</button></div>
      ${S.tmsg ? `<div class="n-msg">${S.tmsg}</div>` : ''}
      <div class="n-agg">${aggs.map(j => { const a = jobAgg(j.job_id); return `<div class="n-aggc"><b>${j.job_id} ${esc(j.job_name)}</b><span>채점 ${a.scored}/${j.task_count} (${pct0(a.rate)}) · 핵심도 평균 ${f2(a.coreAvg)} · 협의 ${a.need}건</span><span class="n-bdg ${a.ok ? 'ok' : a.state.startsWith('자료') ? 'low' : 'hypo'}">${a.state}</span></div>`; }).join('') || '<div class="pending">입력된 업무가 없습니다. 업무 추가·업로드 또는 샘플 업무를 불러오세요 (실제 263개 업무 목록은 제공 전).</div>'}</div>
      <div class="n-scroll"><table class="ov-table n-table"><tr><th scope="col">업무ID</th><th scope="col">직군</th><th scope="col">업무명</th>${['A', 'B', 'C'].map(r => `<th scope="col">중요도${r}</th>`).join('')}${['A', 'B', 'C'].map(r => `<th scope="col">빈도${r}</th>`).join('')}<th scope="col">중요도 평균</th><th scope="col">빈도 평균</th><th scope="col">핵심도</th><th scope="col">편차</th><th scope="col">지식</th><th scope="col">기술</th><th scope="col">태도</th><th scope="col">근거 출처</th><th scope="col"></th></tr>
      ${rows.map(({ t, i }) => { const c = taskCalc(t); return `<tr class="${t.sample ? 'n-sample' : ''}"><td>${esc(t.task_id)}${t.sample ? ' <span class="n-bdg low">샘플</span>' : ''}</td><td>${t.job_id}</td><td><input class="n-in" value="${esc(t.task_name)}" data-chg="taskF" data-i="${i}" data-f="task_name" ${dis(ed)}></td>
        ${[0, 1, 2].map(r => `<td>${sel(t, i, 0, 'importance', r)}</td>`).join('')}${[0, 1, 2].map(r => `<td>${sel(t, i, 0, 'frequency', r)}</td>`).join('')}
        <td class="r">${c.impAvg == null ? '-' : f2(c.impAvg)}</td><td class="r">${c.frAvg == null ? '-' : f2(c.frAvg)}</td><td class="r">${c.core == null ? '-' : f2(c.core)}</td><td class="r">${c.dev == null ? '<span class="na">보류</span>' : c.dev}${c.need ? ' <span class="n-bdg block">협의 필요</span>' : ''}</td>
        ${['knowledge', 'skill', 'attitude', 'source'].map(f => `<td><input class="n-in" value="${esc(t[f] || '')}" data-chg="taskF" data-i="${i}" data-f="${f}" ${dis(ed)}></td>`).join('')}<td><button class="btn" data-act="delTask" data-i="${i}" ${dis(ed)} aria-label="삭제">×</button></td></tr>`; }).join('')}</table></div>
      <div class="note">입력 칸은 연노랑입니다. 샘플 업무는 테스트용이며 실데이터와 구분됩니다. 엑셀(.xlsx)은 CSV로 저장해 업로드하세요.</div></div>`;
  }

  // ----- 5.4 근거 관리 -----
  function vEvidence() {
    const ed = can('evidence'), rows = E.evidence.map((e, i) => ({ e, i })).filter(x => (S.evJob === 'ALL' || x.e.job_id === S.evJob) && (S.evModel === 'ALL' || x.e.model_id === S.evModel));
    const rate = E.evidence.filter(e => e.source_type).length / 120;
    return `<div class="card"><h3>근거 관리 <small>출처 기재율 ${pct0(rate)} (${E.evidence.filter(e => e.source_type).length}/120) · "이전 대화"는 출처로 선택할 수 없습니다</small></h3>
      <div class="n-tools2"><select data-chg="evJob" aria-label="직군">${jobOpts(S.evJob, true)}</select><select data-chg="evModel" aria-label="진단"><option value="ALL">전체 진단</option>${MODELS.map(m => `<option ${S.evModel === m ? 'selected' : ''}>${m}</option>`).join('')}</select>
      <button class="btn" data-act="evCsv">내보내기 CSV</button><button class="btn" data-act="evJson">내보내기 JSON</button></div>
      <div class="n-scroll"><table class="ov-table n-table"><tr><th scope="col">직군</th><th scope="col">진단</th><th scope="col">현재 판단 근거</th><th scope="col">출처 유형</th><th scope="col">출처명</th><th scope="col">인용 위치</th><th scope="col">근거 수준</th><th scope="col">검토자</th><th scope="col">검토일</th><th scope="col">반영 결과</th></tr>
      ${rows.map(({ e, i }) => `<tr><td>${e.job_id} ${esc(JOB[e.job_id].job_name)}</td><td>${e.model_id}</td><td class="n-rat-c">${esc(e.current_rationale)} ${e.source_type ? '' : '<span class="n-bdg block">출처 없음</span>'}</td>
        <td><select class="n-in" data-chg="evF" data-i="${i}" data-f="source_type" ${dis(ed)}>${opt(SRC_TYPES, e.source_type, '(선택)')}</select></td>
        <td><input class="n-in" value="${esc(e.source_name || '')}" data-chg="evF" data-i="${i}" data-f="source_name" ${dis(ed)}></td><td><input class="n-in" value="${esc(e.citation || '')}" data-chg="evF" data-i="${i}" data-f="citation" ${dis(ed)}></td>
        <td><select class="n-in" data-chg="evF" data-i="${i}" data-f="evidence_level" ${dis(ed)}>${opt(['A', 'B', 'C'], e.evidence_level, '-')}</select></td>
        <td><input class="n-in" value="${esc(e.reviewer || '')}" data-chg="evF" data-i="${i}" data-f="reviewer" ${dis(ed)}></td><td><input class="n-in" type="date" value="${esc(e.reviewed_at || '')}" data-chg="evF" data-i="${i}" data-f="reviewed_at" ${dis(ed)}></td>
        <td><select class="n-in" data-chg="evF" data-i="${i}" data-f="result" ${dis(ed)}>${opt(RESULTS, e.result, '-')}</select></td></tr>`).join('')}</table></div></div>`;
  }

  // ----- 5.5 검토 기록 -----
  function vReview() {
    const ed = can('review'), rows = E.reviews.map((r, i) => ({ r, i })).filter(x => (S.rvJob === 'ALL' || x.r.job_id === S.rvJob) && (S.rvModel === 'ALL' || x.r.model_id === S.rvModel));
    const cnt = REV_ST.map(s => `${s} ${E.reviews.filter(r => r.review_status === s).length}`).join(' · ');
    let editor = '';
    if (S.rankEdit) { const { job, model } = S.rankEdit, { list, version } = ranked(job, model);
      editor = `<div class="card n-edit"><h3>순위 수정 — ${job} ${esc(JOB[job].job_name)} · ${model} <small>현재 ${version} → 저장 시 새 버전</small></h3>
        <div class="n-rankgrid">${list.map(x => `<label>${esc(x.name)}<input class="n-in n-n" type="number" min="1" max="${list.length}" step="1" value="${x.rank}" data-code="${x.code}"></label>`).join('')}</div>
        ${model === 'DISC' ? '<div class="note warn-t">DISC 순위를 바꿔도 직군 비중(가정값)은 요소에 고정됩니다.</div>' : ''}
        <div class="n-tools2"><input class="n-in" id="rkBy" placeholder="변경자(필수)" style="width:140px"><input class="n-in" id="rkWhy" placeholder="변경 사유(필수)" style="flex:1;min-width:220px"><button class="btn primary" data-act="rankSave">저장</button><button class="btn" data-act="rankCancel">취소</button></div>
        ${S.tmsg ? `<div class="n-msg bad">${S.tmsg}</div>` : ''}</div>`; }
    return editor + `<div class="card"><h3>검토 기록 <small>${cnt}</small></h3>
      <div class="n-tools2"><select data-chg="rvJob" aria-label="직군">${jobOpts(S.rvJob, true)}</select><select data-chg="rvModel" aria-label="진단"><option value="ALL">전체 진단</option>${MODELS.map(m => `<option ${S.rvModel === m ? 'selected' : ''}>${m}</option>`).join('')}</select><button class="btn" data-act="rvCsv">내보내기 CSV</button></div>
      <div class="n-scroll"><table class="ov-table n-table"><tr><th scope="col">직군</th><th scope="col">진단</th><th scope="col">초기 판단 근거</th><th scope="col">상태</th><th scope="col">검토자</th><th scope="col">수정 근거</th><th scope="col">검토일</th><th scope="col">현재 순위</th></tr>
      ${rows.map(({ r, i }) => { const rk = ranked(r.job_id, r.model_id);
        return `<tr><td>${r.job_id} ${esc(JOB[r.job_id].job_name)}</td><td>${r.model_id}</td><td class="n-rat-c">${esc(r.initial_rationale)}</td>
        <td><select class="n-in" data-chg="rvF" data-i="${i}" data-f="review_status" ${dis(ed)}>${opt(REV_ST, r.review_status)}</select></td><td><input class="n-in" value="${esc(r.reviewer || '')}" data-chg="rvF" data-i="${i}" data-f="reviewer" ${dis(ed)}></td>
        <td><input class="n-in" value="${esc(r.revised || '')}" data-chg="rvF" data-i="${i}" data-f="revised" ${dis(ed)}></td><td><input class="n-in" type="date" value="${esc(r.reviewed_at || '')}" data-chg="rvF" data-i="${i}" data-f="reviewed_at" ${dis(ed)}></td>
        <td><button class="btn" data-act="rankEdit" data-job="${r.job_id}" data-model="${r.model_id}" ${dis(ed)}>${rk.version} 순위 수정</button></td></tr>`; }).join('')}</table></div></div>`;
  }

  // ----- 5.6 진단 프로파일 비교 (개인 입력 · 메모리 전용) -----
  const P0 = () => ({ job: 'J05', mbti: '', enn: '', st: {}, disc: { D: null, I: null, S: null, C: null }, mi: {}, exMI09: false, person: '', stTop: null, miTop: null, discNorm: true });
  const resTxt = '업무 선호 특성의 연관성(이론적 순위)이며 능력·성과·적격성 평가가 아닙니다.';
  // ----- 인재 프로파일(PEOPLE)의 평가자료 → 직군 비교 입력으로 연결 -----
  const ST_ALIAS = { 지휘: '주도력', 중요성: '존재감' };
  const MI_NAME = { 언어: '언어지능', 논리수학: '논리수학지능', 공간: '공간지능', 신체운동: '신체운동지능', 음악: '음악지능', 인간친화: '대인지능', 자기성찰: '개인내적지능', 자연친화: '자연탐구지능' };
  const peopleList = () => (typeof PEOPLE !== 'undefined' ? PEOPLE : []);
  const elByName = (model, n) => ELS(model).find(e => e.name === n);
  function fromPerson(x) {
    const a = x.assessments || {}, o = { mbti: '', enn: '', disc: { D: null, I: null, S: null, C: null }, stTop: null, miTop: null };
    o.mbti = a.mbti ? (elByName('MBTI', a.mbti.type) || {}).element_code || '' : '';
    o.enn = a.enneagram ? 'EN0' + a.enneagram.main : '';
    if (a.disc) ['D', 'I', 'S', 'C'].forEach(k => o.disc[k] = a.disc.scores[k] ?? null);
    if (a.strengths) o.stTop = a.strengths.top.map(n => (elByName('강점혁명', ST_ALIAS[n] || n) || {}).element_code).filter(Boolean);
    if (a.mi) o.miTop = a.mi.ranks.map(n => (elByName('다중지능', MI_NAME[n] || n) || {}).element_code).filter(Boolean);
    const j = D.job_groups.find(g => g.job_name === x.role); o.job = j ? j.job_id : null;
    return o;
  }
  const discNormed = d => { const s = ['D', 'I', 'S', 'C'].reduce((t, k) => t + (d[k] ?? 0), 0); return s > 0 && ['D', 'I', 'S', 'C'].every(k => d[k] != null) ? Object.fromEntries(['D', 'I', 'S', 'C'].map(k => [k, d[k] / s * 100])) : d; };
  // 종합 적합도 가중치 (사용자 지정): 강점혁명 35 · DISC 30 · 다중지능 15 · MBTI 10 · 에니어그램 10
  const FIT_W = { st: 35, disc: 30, mi: 15, mbti: 10, enn: 10 };
  function composite(r) {
    const ks = Object.keys(FIT_W).filter(k => r[k] && r[k].score != null), sw = ks.reduce((s, k) => s + FIT_W[k], 0);
    if (!ks.length) return { total: null, sw: 0, ks };
    const total = ks.reduce((s, k) => s + r[k].score * FIT_W[k], 0) / sw, b = E.fw.bands.slice().sort((x, y) => y.min - x.min).find(x => total >= x.min);
    return { total, sw, ks, band: b ? b.label : '낮음', partial: sw < 100 };
  }
  const ST_REQ_N = 7, stGrade = n => n >= 4 ? '높음' : n >= 2 ? '보통' : '낮음'; // 강점혁명: 필수요소 7개 중 부합 개수 → 4개 이상 높음 / 2~3개 보통 / 0~1개 낮음
  function calcAll(p, jid) { // 진단별 독립 결과 (합산·통합 점수 없음)
    const r = {}, mb = ranked(jid, 'MBTI').list, en = ranked(jid, '에니어그램').list, st = ranked(jid, '강점혁명').list, mi = ranked(jid, '다중지능').list;
    const m = mb.find(x => x.code === p.mbti), e = en.find(x => x.code === p.enn);
    r.mbti = m ? { v: m.rank + '위 / 16', s: m.def || '', score: (16 - m.rank) / 15 * 100 } : null;
    r.enn = e ? { v: e.rank + '위 / 9', s: e.name, score: (9 - e.rank) / 8 * 100 } : null;
    const entered = ELS('강점혁명').filter(x => p.st[x.element_code] != null).length, w1 = weighted(st, p.st, () => true, x => x.weight);
    r.st = entered === 34 && !w1.err ? { score: w1.v, v: f1(w1.v) + ' / 100', s: '직군 TOP10 가중 연관도' } : { v: null, s: entered ? `34개 전체 점수 필요 — 현재 ${entered}/34 (0으로 보지 않음)` : '34개 전체 점수 필요' };
    if (p.stTop && p.stTop.length) { // 직군 필수요소(순위 1~7) 중 개인 강점 TOP5와 부합하는 개수로 등급
      const top7 = st.slice(0, ST_REQ_N), hit = top7.filter(x => p.stTop.includes(x.code)), n = hit.length, g = stGrade(n);
      r.st = { v: n + '/' + p.stTop.length + ' 부합 · ' + g, s: '직군 필수 ' + ST_REQ_N + ': ' + top7.map(x => x.name + (p.stTop.includes(x.code) ? '✓' : '')).join(' · '), score: n / p.stTop.length * 100, n, grade: g, req: top7.map(x => ({ name: x.name, hit: p.stTop.includes(x.code) })) }; }
    const dd = p.discNorm ? discNormed(p.disc) : p.disc, ds = discSim(dd, jid), dsum = ['D', 'I', 'S', 'C'].reduce((s, k) => s + (p.disc[k] ?? 0), 0);
    r.disc = ds.err ? { v: null, s: ds.err, sum: dsum } : { score: ds.v, v: f1(ds.v) + ' / 100', s: '유사도 = 100 − Σ|개인−직군 비중| ÷ 2' + (p.discNorm ? ' (합계 100 환산값)' : ''), sum: dsum, norm: p.discNorm };
    const w2 = weighted(mi, p.mi, x => !(p.exMI09 && x.ext), x => x.weight);
    r.mi = w2.err ? { v: null, s: Object.keys(p.mi).length ? w2.err : '지능별 0~100 점수 필요' } : { score: w2.v, v: f1(w2.v) + ' / 100', s: '직군 순위 가중 연관도' + (p.exMI09 ? ' (실존지능 제외, 재정규화)' : '') };
    if (!r.mi.v && p.miTop) { // 점수가 없으면 순위 환산(1순위 100 ~ 8순위 13, 기존 다중지능 차트와 동일) × 직군 순위 가중치
      const use = mi.filter(x => !x.ext && p.miTop.includes(x.code)), sw = use.reduce((s, x) => s + x.weight, 0);
      if (use.length && sw > 0) { const v = use.reduce((s, x) => s + miScore(p.miTop.indexOf(x.code) + 1) * x.weight, 0) / sw; r.mi = { score: v, v: f1(v) + ' / 100', s: '순위 환산(1순위 100 ~ 8순위 13) × 직군 순위 가중치' }; } }
    if (p.miTop) { const jt = mi.filter(x => !x.ext).slice(0, 3).map(x => x.code), pt = p.miTop.slice(0, 3), hit = pt.filter(c => jt.includes(c)); r.miRef = { n: hit.length, of: 3, names: hit.map(c => EL['다중지능|' + c].name) }; }
    return r;
  }
  const cell = (o, ref) => (o && o.v ? `<div class="n-res"><b>${esc(o.v)}</b></div><small>${esc(o.s)}</small>` : `<div class="n-res">${na}</div><small class="warn-t">${esc(o ? o.s : '미입력')}</small>`)
    + (ref ? `<div class="n-refx">참고(점수 아님): 직군 상위와 일치 <b>${ref.n}/${ref.of}</b>${ref.names.length ? ' · ' + ref.names.map(esc).join(', ') : ''}</div>` : '');
  function profResults() { const p = S.prof, r = calcAll(p, p.job), dsum = r.disc.sum;
    return { mbti: cell(r.mbti), enn: cell(r.enn), st: cell(r.st, r.stRef), disc: cell(r.disc) + `<div class="note warn-t">직군 비중은 가정값 기반입니다 · 입력 합계 ${f1(dsum)}</div>`, mi: cell(r.mi, r.miRef) }; }
  function connTable() { // 인원별 진단 연결표: 원래 순서 그대로, 정렬·합산·순위 없음
    const ppl = peopleList(), jid = S.prof.job; if (!ppl.length) return '';
    const rows = ppl.map(x => { const o = fromPerson(x), p = Object.assign(P0(), { job: jid, mbti: o.mbti, enn: o.enn, disc: o.disc, stTop: o.stTop, miTop: o.miTop, discNorm: S.prof.discNorm }), r = calcAll(p, jid), c = (q, ref) => (q.v ? `<b>${esc(q.v)}</b>` : na) + (ref ? `<br><small>상위 일치 ${ref.n}/${ref.of}</small>` : '');
      return `<tr><td class="k">${esc(x.name)}<br><small>${esc(x.role || '')}</small></td><td>${c(r.mbti)}</td><td>${c(r.enn)}</td><td>${c(r.st, r.stRef)}</td><td>${c(r.disc)}</td><td>${c(r.mi, r.miRef)}</td></tr>`; }).join('');
    return `<div class="card"><h3>인원별 진단 연결표 — ${jid} ${esc(JOB[jid].job_name)} <small>불러온 인재 프로파일 ${ppl.length}명 · 입력 순서 그대로 · 정렬·합산·순위 없음</small></h3>
      <div class="n-scroll"><table class="ov-table n-table"><tr><th scope="col">인원</th><th scope="col">MBTI 직군 순위</th><th scope="col">에니어그램 직군 순위</th><th scope="col">강점혁명</th><th scope="col">DISC 유사도</th><th scope="col">다중지능</th></tr>${rows}</table></div>
      <div class="note">${resTxt} 강점·다중지능은 순위 자료만 있어 점수 계산 대신 직군 상위와의 일치 수만 참고로 표시합니다. 인원 간 비교·선별·합격/배치 판단에 사용할 수 없습니다.</div></div>`; }
  function vProfile() {
    if (!S.prof) S.prof = P0(); const p = S.prof, people = peopleList();
    const panel = (key, title, body) => `<div class="n-panel"><h4>${title}</h4>${body}<div class="n-resbox" id="res-${key}"></div><div class="note">${resTxt}</div></div>`;
    const stIn = ELS('강점혁명').map(x => `<label class="n-mini">${esc(x.name)}${p.stTop && p.stTop.includes(x.element_code) ? ' ★' : ''}<input class="n-in n-n" type="number" min="0" max="100" step="0.1" data-prof="st" data-code="${x.element_code}" value="${p.st[x.element_code] ?? ''}"></label>`).join('');
    return `<div class="card"><h3>진단 프로파일 비교 <small>진단별로 독립 표시 · 통합 점수 없음 · 입력값은 메모리에만 있고 새로고침 시 사라집니다</small></h3>
      <div class="n-tools2"><label class="n-lbl" for="pfJob">비교 직군</label><select id="pfJob" data-prof="job">${jobOpts(p.job)}</select>
      ${people.length ? `<label class="n-lbl" for="pfPerson">인재 프로파일에서 평가자료 불러오기</label><select id="pfPerson" data-prof="person"><option value="">(선택)</option>${people.map(x => `<option value="${x.id}" ${p.person === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>` : '<small>인재 프로파일에 데이터가 없습니다 (데이터 업로드 후 선택 가능)</small>'}
      <label class="n-chk"><input type="checkbox" data-prof="discNorm" ${p.discNorm ? 'checked' : ''}> DISC 합계가 100이 아니면 100으로 환산해 계산</label>
      <button class="btn" data-act="profClear">입력 지우기</button></div>
      ${p.person ? '<div class="note">불러온 항목: MBTI·에니어그램(유형), DISC(점수), 강점 TOP5(★), 다중지능 순위. 강점혁명 34개·다중지능 점수는 직접 입력하면 연관도가 계산됩니다.</div>' : ''}
      <div class="n-panels">
      ${panel('mbti', 'MBTI', `<select class="n-in" data-prof="mbti"><option value="">(유형 선택)</option>${ELS('MBTI').map(x => `<option value="${x.element_code}" ${p.mbti === x.element_code ? 'selected' : ''}>${x.name}</option>`).join('')}</select>`)}
      ${panel('enn', '에니어그램', `<select class="n-in" data-prof="enn"><option value="">(유형 선택)</option>${ELS('에니어그램').map(x => `<option value="${x.element_code}" ${p.enn === x.element_code ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>`)}
      ${panel('st', '강점혁명', `<div class="n-scroll2">${stIn}</div>`)}
      ${panel('disc', 'DISC', `<div class="n-disc">${['D', 'I', 'S', 'C'].map(k => `<label class="n-mini">${k}<input class="n-in n-n" type="number" min="0" max="100" step="0.1" data-prof="disc" data-k="${k}" value="${p.disc[k] ?? ''}"></label>`).join('')}</div>`)}
      ${panel('mi', '다중지능', `<div class="n-scroll2">${ELS('다중지능').map(x => `<label class="n-mini">${esc(x.name)}${p.miTop && p.miTop.indexOf(x.element_code) >= 0 && p.miTop.indexOf(x.element_code) < 3 ? ' ★' : ''}<input class="n-in n-n" type="number" min="0" max="100" step="0.1" data-prof="mi" data-code="${x.element_code}" value="${p.mi[x.element_code] ?? ''}"></label>`).join('')}</div><label class="n-chk"><input type="checkbox" data-prof="exMI09" ${p.exMI09 ? 'checked' : ''}> 실존지능(확장 모델) 제외</label>`)}
      </div></div><div id="connTbl">${connTable()}</div>`;
  }

  // ----- 5.7 적합도 산정 -----
  function vFit() {
    const fw = E.fw, F = S.personal, j = S.fit || (S.fit = 'J05'), draft = '<span class="n-bdg hypo">초안 가중치</span>';
    const r = fitCalc(j, F.fit, fw), agg = jobAgg(j);
    const cur = r.blocked ? `<div class="n-verdict block"><b>판정 불가</b><ul>${r.reasons.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`
      : `<div class="n-verdict ${r.band === '높음' ? 'ok' : r.band === '보통' ? 'mid' : 'low'}"><b>${r.band}</b><span>총점 ${f1(r.total)} (입력 가중치 ${r.sumW}% 기준 환산)</span>${r.band === '낮음' ? '<p>근거 부족 또는 요건 미충족. 보완 영역 확인</p>' : ''}</div>`;
    const wForm = fw.components.map(c => `<label class="n-mini">${esc(c.name)} (%)<input class="n-in n-n" type="number" min="0" max="${c.id === 'trait_reference' ? fw.rules.trait_reference_max_weight_pct : 100}" step="1" data-w="${c.id}" value="${c.weight_pct}" ${dis(can('fit'))}></label>`).join('');
    return `<div class="card"><h3>적합도 산정 ${draft} <small>참고 정보 · 자동 인사 결정에 사용 금지 · 입력 점수는 메모리에만 있고 새로고침 시 사라집니다</small></h3>
      <div class="n-tools2"><label class="n-lbl" for="ftJob">직군</label><select id="ftJob" data-fit="job">${jobOpts(j)}</select><span class="n-bdg ${agg.ok ? 'ok' : 'hypo'}">${agg.state}</span>
        <label class="n-lbl" for="ftName">이름·사번(선택, 직접 입력 시에만 내보내기에 포함)</label><input class="n-in" id="ftName" data-fit="name" value="${esc(F.name)}" style="width:150px"></div>
      ${fitRef()}<div class="n-fitgrid"><div>
      <table class="ov-table n-table"><tr><th scope="col">구성요소</th><th scope="col">근거 수준</th><th scope="col">가중치</th><th scope="col">점수(0~100)</th><th scope="col">기여</th></tr>
      ${fw.components.map(c => { const x = r.contrib.find(y => y.c.id === c.id); return `<tr><td>${esc(c.name)} ${c.required ? '<small class="warn-t">필수</small>' : ''}<br><small>${esc(c.note)}</small></td><td>${c.evidence_level}</td><td class="r">${c.weight_pct}%</td>
        <td><input class="n-in n-n" type="number" min="0" max="100" step="0.1" data-fit="${c.id}" value="${F.fit[c.id] ?? ''}" aria-label="${esc(c.name)} 점수"></td><td class="r" id="ftk-${c.id}">${x ? f1(x.k) : '<span class="na">미입력</span>'}</td></tr>`; }).join('')}</table></div>
      <div id="ftRes">${cur}</div></div>
      <div class="n-tools2"><button class="btn" data-act="fitJson">결과 내보내기 JSON</button><button class="btn" data-act="fitPrint">인쇄</button><button class="btn" data-act="fitSample">테스트 점수 불러오기(가상)</button><button class="btn" data-act="fitClear">입력 지우기</button></div>
      <div class="n-interp">참고 정보이며 자동 인사 결정에 사용할 수 없습니다. 결과 파일에는 익명 ID가 기본이며, 이름·사번은 위에 직접 입력한 경우에만 포함됩니다.</div></div>
      <div class="card"><h3>가중치·구간 설정 ${draft} <small>${esc(fw.status)}</small></h3>
        <div class="n-fitw">${wForm}<label class="n-mini">높음 최소<input class="n-in n-n" type="number" id="bHigh" value="${fw.bands.find(b => b.label === '높음').min}" ${dis(can('fit'))}></label><label class="n-mini">보통 최소<input class="n-in n-n" type="number" id="bMid" value="${fw.bands.find(b => b.label === '보통').min}" ${dis(can('fit'))}></label></div>
        <div class="n-tools2"><input class="n-in" id="wBy" placeholder="변경자(필수)" style="width:140px"><input class="n-in" id="wWhy" placeholder="변경 사유(필수)" style="flex:1;min-width:220px"><button class="btn primary" data-act="wSave" ${dis(can('fit'))}>저장</button></div>
        ${S.tmsg ? `<div class="n-msg bad">${S.tmsg}</div>` : ''}<div class="note">합계 100 · 성향·강점 진단 상한 ${fw.rules.trait_reference_max_weight_pct}% (화면에서도 강제). 변경은 이력에 기록됩니다.</div></div>`;
  }
  function fitRef() {
    const ppl = peopleList(), F = S.personal; if (!ppl.length) return "";
    const x = ppl.find(y => y.id === F.pid); let body = "";
    if (x) { const o = fromPerson(x), r = calcAll(Object.assign(P0(), { job: S.fit, mbti: o.mbti, enn: o.enn, disc: o.disc, stTop: o.stTop, miTop: o.miTop, discNorm: true }), S.fit);
      const c = (t, q, ref) => { q = q || { s: "미입력" }; return `<tr><td>${t}</td><td>${q.v ? "<b>" + esc(q.v) + "</b>" : na}</td><td><small>${esc(q.s)}${ref ? " · 직군 상위 일치 " + ref.n + "/" + ref.of : ""}</small></td></tr>`; };
      body = `<table class="ov-table n-table"><tr><th scope="col">진단</th><th scope="col">직군 기준 결과</th><th scope="col">비고</th></tr>${c("MBTI", r.mbti)}${c("에니어그램", r.enn)}${c("강점혁명", r.st, r.stRef)}${c("DISC", r.disc)}${c("다중지능", r.mi, r.miRef)}</table><div class="note">DISC는 합계 100 환산값. 진단 결과는 합산하지 않으며, 위 내용을 참고해 담당자가 "성향·강점 진단(참고)" 점수를 직접 입력합니다. 이 점수는 총점의 ${E.fw.rules.trait_reference_max_weight_pct}% 이하이고 단독 판정할 수 없습니다.</div>`; }
    return `<div class="card"><h3>평가자료 연결 <small>인재 프로파일 → ${S.fit} ${esc(JOB[S.fit].job_name)} 기준 진단별 결과(참고)</small></h3><div class="n-tools2"><label class="n-lbl" for="ftPerson">인재 선택</label><select id="ftPerson" data-fit="person"><option value="">(선택)</option>${ppl.map(y => `<option value="${y.id}" ${F.pid === y.id ? "selected" : ""}>${esc(y.name)}</option>`).join("")}</select></div>${body}</div>`; }
  function fitResultHtml() {
    const r = fitCalc(S.fit, S.personal.fit, E.fw);
    return r.blocked ? `<div class="n-verdict block"><b>판정 불가</b><ul>${r.reasons.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`
      : `<div class="n-verdict ${r.band === '높음' ? 'ok' : r.band === '보통' ? 'mid' : 'low'}"><b>${r.band}</b><span>총점 ${f1(r.total)} (입력 가중치 ${r.sumW}% 기준 환산)</span>${r.band === '낮음' ? '<p>근거 부족 또는 요건 미충족. 보완 영역 확인</p>' : ''}</div>`;
  }

  // ----- 5.8 보완과제·검증계획 -----
  function vPlan() {
    const ed = can('plan'), imp = E.improvement, ST = ['미착수', '진행 중', '완료'];
    const done = imp.filter(x => x['상태'] === '완료').length;
    const inp = (arr, i, f, wide) => `<input class="n-in" value="${esc(arr[i][f] || '')}" data-chg="planF" data-list="${arr === E.improvement ? 'improvement' : 'validation'}" data-i="${i}" data-f="${f}" ${dis(ed)}>`;
    return `<div class="card"><h3>보완과제 <small>진행률 ${pct0(done / imp.length)} (${done}/${imp.length}) · 우선순위 "상" 미완료 ${imp.filter(x => x['우선순위'] === '상' && x['상태'] !== '완료').length}건</small></h3>
      <div class="n-scroll"><table class="ov-table n-table"><tr><th scope="col">번호</th><th scope="col">영역</th><th scope="col">현재 상태(문제)</th><th scope="col">보완 내용</th><th scope="col">완료 기준</th><th scope="col">우선순위</th><th scope="col">담당</th><th scope="col">상태</th></tr>
      ${imp.map((x, i) => `<tr><td>${x['번호']}</td><td>${esc(x['영역'])}</td><td class="n-rat-c">${esc(x['현재 상태(문제)'])}</td><td class="n-rat-c">${esc(x['보완 내용'])}</td><td class="n-rat-c">${esc(x['완료 기준'])}</td>
        <td><select class="n-in" data-chg="planF" data-list="improvement" data-i="${i}" data-f="우선순위" ${dis(ed)}>${opt(['상', '중', '하'], x['우선순위'])}</select></td><td>${inp(imp, i, '담당')}</td>
        <td><select class="n-in" data-chg="planF" data-list="improvement" data-i="${i}" data-f="상태" ${dis(ed)}>${opt(ST, x['상태'])}</select></td></tr>`).join('')}</table></div></div>
      <div class="card"><h3>검증계획 <small>7단계</small></h3><div class="n-scroll"><table class="ov-table n-table"><tr><th scope="col">단계</th><th scope="col">검증 항목</th><th scope="col">방법</th><th scope="col">판정 기준(초안)</th><th scope="col">시기</th><th scope="col">결과</th><th scope="col">상태</th></tr>
      ${E.validation.map((x, i) => `<tr><td>${x['단계']}</td><td class="n-rat-c">${esc(x['검증 항목'])}</td><td class="n-rat-c">${esc(x['방법'])}</td><td class="n-rat-c">${esc(x['판정 기준(초안)'])}</td><td>${inp(E.validation, i, '시기')}</td><td>${inp(E.validation, i, '결과')}</td>
        <td><select class="n-in" data-chg="planF" data-list="validation" data-i="${i}" data-f="상태" ${dis(ed)}>${opt(ST, x['상태'])}</select></td></tr>`).join('')}</table></div>
      ${ed ? '' : '<div class="note">편집은 인사 담당자 모드에서만 가능합니다.</div>'}</div>`;
  }

  // ----- 5.9 가드레일·도움말 -----
  function vGuard() {
    const ed = S.mode === 'manager';
    return `<div class="card"><h3>활용 가드레일 <small>11건 · 확인자·확인일 입력</small></h3><div class="n-scroll"><table class="ov-table n-table"><tr><th scope="col">구분</th><th scope="col">내용</th><th scope="col">근거 또는 비고</th><th scope="col">확인자</th><th scope="col">확인일</th></tr>
      ${E.guardrails.map((g, i) => `<tr><td><span class="n-bdg ${g['구분'] === '금지' ? 'block' : g['구분'] === '허용' ? 'ok' : 'review'}">${esc(g['구분'])}</span></td><td class="n-rat-c">${esc(g['내용'])}</td><td class="n-rat-c">${esc(g['근거 또는 비고'])}</td>
        <td><input class="n-in" value="${esc(g['확인자'] || '')}" data-chg="grF" data-i="${i}" data-f="확인자" ${dis(ed)}></td><td><input class="n-in" type="date" value="${esc(g['확인일'] || '')}" data-chg="grF" data-i="${i}" data-f="확인일" ${dis(ed)}></td></tr>`).join('')}</table></div></div>
      <div class="grid" style="grid-template-columns:1fr 1fr;margin-top:14px"><div class="card"><h3>도움말</h3><ul class="ov-list">
        <li>이 도구는 <b>로컬 도구</b>입니다. 모드 전환(담당자/평가자/열람자)은 화면 노출만 제어하며, 실제 접근 통제는 배포 환경(사내망·파일 접근 권한)이 담당합니다.</li>
        <li>${FIXED_NOTE}</li><li>5개 진단은 독립 병렬로 표시하며 합산·개인 순위·자동 합격/불합격/배치 판단을 하지 않습니다. 성향진단은 적합도 총점의 10% 이하이며 단독 판정할 수 없습니다.</li>
        <li>미검사·미입력은 0점이 아니라 <b>미산정</b>입니다.</li><li>개인 점수(진단 프로파일 비교·적합도 산정)는 메모리에만 있고 새로고침 시 사라집니다. 서버·외부로 전송하지 않습니다.</li>
        <li>편집한 업무 채점·근거·검토·보완과제는 <b>내보내기</b>가 기본 보관 방법이며, 편의를 위해 이 브라우저의 임시 저장소(IndexedDB)에도 자동 저장됩니다. 공용 PC에서는 아래 <b>초기화</b>를 사용하세요.</li></ul>
        <div class="n-tools2"><button class="btn" data-act="allJson">전체 편집본 내보내기(JSON)</button><button class="btn" data-act="resetAll">저장된 편집 내용 초기화</button></div></div>
        <div class="card"><h3>데이터 현황</h3><div class="kv"><span>직군 · 진단요소 · 매핑</span><span>24 · 72 · 1,152</span></div><div class="kv"><span>검토기록 · 근거 · 보완과제 · 검증계획</span><span>120 · 120 · 14 · 7</span></div>
        <div class="kv"><span>무결성 검사</span><span>${INTEG.length ? '<span class="n-bdg block">실패 ' + INTEG.length + '</span>' : '<span class="n-bdg ok">통과</span>'}</span></div><div class="kv"><span>매핑 버전</span><span>v0.1${Object.keys(E.rankOv).length ? ' + 수정 ' + Object.keys(E.rankOv).length + '건' : ''}</span></div>
        <div class="kv"><span>NCS 직군명 공식 대조</span><span>미확인(ncs_name_verified=false)</span></div></div></div>
      <div class="card" style="margin-top:14px"><h3>변경 이력 <small>순위·가중치·검토 상태 변경</small></h3>${E.audit.length ? `<table class="ov-table n-table"><tr><th scope="col">일시</th><th scope="col">변경자</th><th scope="col">내용</th><th scope="col">사유</th></tr>${E.audit.slice(0, 100).map(a => `<tr><td>${a.at}</td><td>${esc(a.by)}</td><td>${esc(a.what)}</td><td>${esc(a.reason)}</td></tr>`).join('')}</table>` : '<div class="pending">변경 이력이 없습니다.</div>'}</div>`;
  }

  // ====================== 셸 ======================
  const VIEWS = { summary: vSummary, job: vJob, tasks: vTasks, evidence: vEvidence, review: vReview, profile: vProfile, fit: vFit, plan: vPlan, guard: vGuard };
  function shell() {
    const tabs = TABS.filter(t => t[2].includes(S.mode));
    if (!tabs.some(t => t[0] === S.tab)) S.tab = 'summary';
    root.innerHTML = `${banner()}<header class="top"><div><h1>NCS 직군 · 5진단 프로파일</h1>
      <p class="sub">24개 직군 × MBTI·에니어그램·강점혁명·DISC·다중지능의 직군 매핑 조회, 업무 채점·근거 관리, 직무 근접 근거 중심의 적합도 산정을 지원합니다.</p></div>
      <div class="n-modebox"><label class="n-lbl" for="nMode">모드</label><select id="nMode" data-chg="mode">${Object.entries(MODE_LABEL).map(([k, v]) => `<option value="${k}" ${S.mode === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <small>${INTEG.length ? '<b class="warn-t">데이터 무결성 오류</b>' : '데이터 무결성 통과'}</small></div></header>
      <div class="tabs main-tabs n-tabs" role="tablist">${tabs.map(t => `<button class="tab ${S.tab === t[0] ? 'active' : ''}" data-act="tab" data-id="${t[0]}" role="tab">${t[1]}</button>`).join('')}</div>
      <div id="nBody"></div><div class="n-foot">편집 내용은 이 브라우저의 임시 저장소에 자동 저장되며, 개인 점수는 저장되지 않습니다. 보관이 필요하면 내보내기를 사용하세요.</div>`;
    body();
  }
  function body() { const el = $('#nBody'); if (!el) return;
    if (INTEG.length) { el.innerHTML = `<div class="card"><h3>데이터 무결성 검사 실패</h3><ul class="errs">${INTEG.slice(0, 50).map(x => `<li>${esc(x)}</li>`).join('')}</ul><div class="note">검사를 통과하기 전에는 화면을 표시하지 않습니다.</div></div>`; return; }
    el.innerHTML = VIEWS[S.tab](); if (S.tab === 'profile') refreshProf(); }
  function refreshProf() { const r = profResults(); Object.keys(r).forEach(k => { const el = $('#res-' + k); if (el) el.innerHTML = r[k]; }); const ct = $('#connTbl'); if (ct) ct.innerHTML = connTable(); }

  // ---------- 모달 (가드레일 확인 · 세션당 1회) ----------
  function guardModal() {
    if (sessionStorage.getItem('ncs_guard_ok')) return;
    const m = document.createElement('div'); m.className = 'modal'; m.id = 'nGuardModal';
    m.innerHTML = `<div class="modal-box"><div class="modal-head"><h3>활용 가드레일 확인</h3></div><p class="note">이 도구를 사용하기 전에 아래 원칙을 확인해 주세요.</p>
      <ul class="n-gr">${D.guardrails.map(g => `<li><span class="n-bdg ${g['구분'] === '금지' ? 'block' : g['구분'] === '허용' ? 'ok' : 'review'}">${esc(g['구분'])}</span> ${esc(g['내용'])}</li>`).join('')}</ul>
      <div class="n-tools2"><button class="btn primary" id="nGuardOk">확인하고 진입</button><button class="btn" id="nGuardNo">돌아가기</button></div></div>`;
    document.body.appendChild(m);
    m.querySelector('#nGuardOk').onclick = () => { sessionStorage.setItem('ncs_guard_ok', '1'); m.remove(); };
    m.querySelector('#nGuardNo').onclick = () => { m.remove(); window.NCS_leave && window.NCS_leave(); };
  }

  // ====================== 이벤트 ======================
  const A = {
    tab: el => { S.tab = el.dataset.id; S.tmsg = ''; shell(); },
    openJob: el => { S.job = el.dataset.id; S.tab = 'job'; shell(); },
    goTasks: el => { S.taskJob = el.dataset.id; S.tab = 'tasks'; shell(); },
    addTask: () => { const jid = S.taskJob === 'ALL' ? 'J05' : S.taskJob; let n = E.tasks.length + 1, id; do { id = `T-${jid}-${String(n++).padStart(3, '0')}`; } while (E.tasks.some(t => t.task_id === id));
      E.tasks.push({ task_id: id, job_id: jid, task_name: '', raters: ['A', 'B', 'C'].map(r => ({ rater_id: r, importance: null, frequency: null })), knowledge: '', skill: '', attitude: '', source: '' }); save(); body(); },
    delTask: el => { E.tasks.splice(Number(el.dataset.i), 1); save(); body(); },
    taskCsv: () => download('업무채점.csv', toCSV([TASK_HEAD, ...E.tasks.map(taskRow)]), 'text/csv'),
    taskJson: () => download('업무채점.json', JSON.stringify({ tasks: E.tasks }, null, 1), 'application/json'),
    taskTpl: () => download('업무채점_양식.csv', toCSV([TASK_HEAD, ['T-001', 'J05', '경영기획', '(업무명)', 3, 3, 4, 3, 3, 3, '', '', '', '']]), 'text/csv'),
    taskSample: () => { D.sample_tasks.forEach(t => { if (!E.tasks.some(x => x.task_id === t.task_id)) E.tasks.push(clone(t)); }); save(); body(); },
    evCsv: () => download('근거관리.csv', toCSV([['직군코드', '진단', '현재 판단 근거', '출처 유형', '출처명', '인용 위치', '근거 수준', '검토자', '검토일', '반영 결과'], ...E.evidence.map(e => [e.job_id, e.model_id, e.current_rationale, e.source_type, e.source_name, e.citation, e.evidence_level, e.reviewer, e.reviewed_at, e.result])]), 'text/csv'),
    evJson: () => download('근거관리.json', JSON.stringify(E.evidence, null, 1), 'application/json'),
    rvCsv: () => download('검토기록.csv', toCSV([['직군코드', '진단', '초기 판단 근거', '상태', '검토자', '수정 근거', '검토일'], ...E.reviews.map(r => [r.job_id, r.model_id, r.initial_rationale, r.review_status, r.reviewer, r.revised, r.reviewed_at])]), 'text/csv'),
    rankEdit: el => { S.rankEdit = { job: el.dataset.job, model: el.dataset.model }; S.tmsg = ''; body(); window.scrollTo({ top: 0, behavior: 'smooth' }); },
    rankCancel: () => { S.rankEdit = null; S.tmsg = ''; body(); },
    rankSave: () => { const { job, model } = S.rankEdit, inputs = [...root.querySelectorAll('.n-rankgrid input')], n = inputs.length;
      const vals = inputs.map(i => Number(i.value)), by = $('#rkBy').value.trim(), why = $('#rkWhy').value.trim();
      const bad = vals.some(v => !Number.isInteger(v) || v < 1 || v > n), dup = new Set(vals).size !== n;
      if (bad || dup) { S.tmsg = `저장 거부: 순위는 1~${n}의 정수여야 하며 중복될 수 없습니다.`; body(); return; }
      if (!by || !why) { S.tmsg = '변경자와 변경 사유를 입력하세요.'; body(); return; }
      const key = job + '|' + model, prev = E.rankOv[key], vn = prev ? 'v0.' + (Number(prev.version.slice(3)) + 1) : 'v0.2';
      const before = ranked(job, model).list.map(x => x.name + ':' + x.rank).join(' ');
      const ranks = {}; inputs.forEach((i, k) => ranks[i.dataset.code] = vals[k]); E.rankOv[key] = { version: vn, ranks };
      audit(`${job} ${model} 순위 수정 → ${vn} (이전: ${before})`, why, by); S.rankEdit = null; S.tmsg = ''; save(); body(); },
    fitJson: () => { const r = fitCalc(S.fit, S.personal.fit, E.fw), anon = 'ANON-' + Math.random().toString(36).slice(2, 8).toUpperCase();
      const o = { id: S.personal.name.trim() || anon, job: S.fit, exported_at: nowStr(), 구분: '참고 정보 — 자동 인사 결정에 사용 금지', 가중치_상태: E.fw.status, 판정: r.blocked ? '판정 불가' : r.band, 사유: r.reasons, 총점: r.blocked ? null : Math.round(r.total * 10) / 10, 구성요소: r.contrib.map(x => ({ 구성요소: x.c.name, 점수: x.v, 가중치: x.c.weight_pct, 기여: Math.round(x.k * 10) / 10 })) };
      download('적합도_참고결과_' + (S.personal.name.trim() ? '입력ID' : anon) + '.json', JSON.stringify(o, null, 1), 'application/json'); },
    fitPrint: () => window.print(),
    fitSample: () => { const s = D.sample_fit[0]; S.fit = s.job_id; S.personal.fit = clone(s.scores); body(); },
    fitClear: () => { S.personal.fit = {}; S.personal.name = ''; body(); },
    wSave: () => { const fw = clone(E.fw), by = $('#wBy').value.trim(), why = $('#wWhy').value.trim();
      root.querySelectorAll('[data-w]').forEach(i => { fw.components.find(c => c.id === i.dataset.w).weight_pct = Number(i.value); });
      const hi = Number($('#bHigh').value), mid = Number($('#bMid').value);
      const sum = fw.components.reduce((s, c) => s + c.weight_pct, 0), tr = fw.components.find(c => c.id === 'trait_reference').weight_pct;
      let err = sum !== 100 ? `가중치 합계가 100이어야 합니다 (현재 ${sum})` : tr > fw.rules.trait_reference_max_weight_pct ? `성향·강점 진단은 ${fw.rules.trait_reference_max_weight_pct}%를 넘을 수 없습니다` : !(hi > mid && mid >= 0) ? '구간은 높음 > 보통 ≥ 0 이어야 합니다' : !by || !why ? '변경자와 변경 사유를 입력하세요' : '';
      if (err) { S.tmsg = '저장 거부: ' + err; body(); return; }
      fw.bands.find(b => b.label === '높음').min = hi; fw.bands.find(b => b.label === '보통').min = mid;
      audit('적합도 가중치·구간 변경: ' + fw.components.map(c => `${c.name} ${c.weight_pct}%`).join(', ') + ` / 높음≥${hi}, 보통≥${mid}`, why, by); E.fw = fw; S.tmsg = ''; save(); body(); },
    profClear: () => { S.prof = P0(); body(); },
    allJson: () => download('NCS_편집본.json', JSON.stringify(E, null, 1), 'application/json'),
    resetAll: async () => { if (!confirm('이 브라우저에 저장된 편집 내용(업무 채점·근거·검토·보완과제 등)을 모두 초기화합니다. 계속할까요?')) return; await idbClear(); E = fresh(); S.rankEdit = null; shell(); }
  };
  const C = {
    mode: el => { S.mode = el.value; S.tmsg = ''; shell(); },
    pickJob: el => { S.job = el.value; body(); },
    note: el => { E.jobNotes[el.dataset.id] = el.value; save(); },
    taskJob: el => { S.taskJob = el.value; body(); }, evJob: el => { S.evJob = el.value; body(); }, evModel: el => { S.evModel = el.value; body(); }, rvJob: el => { S.rvJob = el.value; body(); }, rvModel: el => { S.rvModel = el.value; body(); },
    taskF: el => { E.tasks[el.dataset.i][el.dataset.f] = el.value; save(); },
    taskR: el => { const v = el.value === '' ? null : Number(el.value); if (v != null && (!Number.isInteger(v) || v < 1 || v > 5)) { el.value = ''; S.tmsg = '중요도·빈도는 1~5 정수여야 합니다.'; E.tasks[el.dataset.i].raters[el.dataset.r][el.dataset.f] = null; }
      else { E.tasks[el.dataset.i].raters[el.dataset.r][el.dataset.f] = v; S.tmsg = ''; } save(); body(); },
    taskUp: async el => { const f = el.files[0]; if (!f) return; const rows = parseCSV(decode(await f.arrayBuffer())), errs = []; let ok = 0;
      const h = (rows[0] || []).map(x => x.trim()), ix = n => h.indexOf(n);
      if (['업무ID', '직군코드', '업무명'].some(n => ix(n) < 0)) { S.tmsg = "첫 줄에 '업무ID', '직군코드', '업무명' 열이 필요합니다. 양식을 내려받아 확인하세요."; body(); return; }
      const seen = new Set(E.tasks.map(t => t.task_id)), g = (r, n) => (ix(n) >= 0 ? (r[ix(n)] || '').trim() : '');
      rows.slice(1).forEach((r, k) => { const ln = k + 2, id = g(r, '업무ID'), jid = g(r, '직군코드'), bad = [];
        if (!id) bad.push('업무ID 없음'); else if (seen.has(id)) bad.push('업무ID 중복'); if (!JOB[jid]) bad.push(`직군코드 '${jid}' 없음`); if (!g(r, '업무명')) bad.push('업무명 없음');
        const sc = ['중요도', '빈도'].map(p => ['A', 'B', 'C'].map(x => { const v = g(r, p + x); if (v === '') return null; const n = Number(v); if (!Number.isInteger(n) || n < 1 || n > 5) { bad.push(`${p}${x} '${v}' 은(는) 1~5 정수가 아님`); return null; } return n; }));
        if (bad.length) { errs.push(`${ln}행: ${bad.join(', ')}`); return; }
        seen.add(id); ok++; E.tasks.push({ task_id: id, job_id: jid, task_name: g(r, '업무명'), raters: ['A', 'B', 'C'].map((rr, q) => ({ rater_id: rr, importance: sc[0][q], frequency: sc[1][q] })), knowledge: g(r, '지식'), skill: g(r, '기술'), attitude: g(r, '태도'), source: g(r, '근거 출처') }); });
      S.tmsg = `업로드 완료: ${ok}건 반영 · 오류 행 ${errs.length}건(건너뜀)${errs.length ? '<br>' + errs.slice(0, 20).map(esc).join('<br>') : ''}`; save(); body(); },
    evF: el => { const e = E.evidence[el.dataset.i]; const old = e[el.dataset.f]; e[el.dataset.f] = el.value || null; if (el.dataset.f === 'result' && old !== e.result) audit(`${e.job_id} ${e.model_id} 근거 반영 결과: ${old || '-'} → ${e.result || '-'}`, '', e.reviewer || ''); save(); body(); },
    rvF: el => { const r = E.reviews[el.dataset.i], old = r[el.dataset.f]; r[el.dataset.f] = el.value || null; if (el.dataset.f === 'review_status') { audit(`${r.job_id} ${r.model_id} 검토 상태: ${old} → ${r.review_status}`, '', r.reviewer || ''); } save(); body(); },
    planF: el => { E[el.dataset.list][el.dataset.i][el.dataset.f] = el.value || null; save(); body(); },
    grF: el => { E.guardrails[el.dataset.i][el.dataset.f] = el.value || null; save(); }
  };
  root.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (!el || !root.contains(el)) return; if (el.tagName === 'A') e.preventDefault(); A[el.dataset.act] && A[el.dataset.act](el); });
  root.addEventListener('change', e => { const t = e.target;
    if (t.dataset.chg && C[t.dataset.chg]) { C[t.dataset.chg](t); return; }
    if (t.dataset.fit) { // 적합도 입력(메모리 전용)
      const k = t.dataset.fit; if (k === 'job') { S.fit = t.value; body(); return; } if (k === 'name') { S.personal.name = t.value; return; } if (k === 'person') { S.personal.pid = t.value; body(); return; }
      S.personal.fit[k] = num(t.value) == null ? undefined : Math.max(0, Math.min(100, num(t.value))); if (S.personal.fit[k] === undefined) delete S.personal.fit[k]; body(); return; }
    if (t.dataset.prof) { const p = S.prof, k = t.dataset.prof;
      if (k === 'job') { p.job = t.value; refreshProf(); } else if (k === 'person') { p.person = t.value; const x = peopleList().find(y => y.id === t.value);
        if (x) { const o = fromPerson(x); p.mbti = o.mbti; p.enn = o.enn; p.disc = o.disc; p.stTop = o.stTop; p.miTop = o.miTop; p.st = {}; p.mi = {}; if (o.job) p.job = o.job; } else { p.stTop = null; p.miTop = null; } body(); }
      else if (k === 'discNorm') { p.discNorm = t.checked; refreshProf(); }
      else if (k === 'mbti' || k === 'enn') { p[k] = t.value; refreshProf(); } else if (k === 'exMI09') { p.exMI09 = t.checked; refreshProf(); } }
  });
  root.addEventListener('input', e => { const t = e.target; // 개인 점수는 화면만 갱신 (저장 없음)
    if (t.dataset.fit && !['job', 'name', 'person'].includes(t.dataset.fit)) { const k = t.dataset.fit, v = num(t.value); if (v == null) delete S.personal.fit[k]; else S.personal.fit[k] = Math.max(0, Math.min(100, v));
      const rr = $('#ftRes'); if (rr) rr.innerHTML = fitResultHtml(); const r = fitCalc(S.fit, S.personal.fit, E.fw); E.fw.components.forEach(c => { const el = $('#ftk-' + c.id), x = r.contrib.find(y => y.c.id === c.id); if (el) el.innerHTML = x ? f1(x.k) : '<span class="na">미입력</span>'; }); return; }
    if (t.dataset.prof === 'st' || t.dataset.prof === 'mi') { const v = num(t.value); if (v == null) delete S.prof[t.dataset.prof][t.dataset.code]; else S.prof[t.dataset.prof][t.dataset.code] = Math.max(0, Math.min(100, v)); refreshProf(); }
    else if (t.dataset.prof === 'disc') { const v = num(t.value); S.prof.disc[t.dataset.k] = v == null ? null : Math.max(0, Math.min(100, v)); refreshProf(); }
  });

  // ---------- 작업공간 전환 (사이드바) ----------
  function activate(ws) {
    document.querySelectorAll('[data-ws]').forEach(a => a.classList.toggle('active', a.dataset.ws === ws));
    const p = document.getElementById('ws-people'); if (p) p.hidden = ws !== 'people'; root.hidden = ws !== 'ncs';
    [['basis', 'basisPage'], ['org', 'orgPage'], ['matrix', 'matrixPage'], ['quad', 'quadPage'], ['set', 'settingsPage']].forEach(([n, f]) => { const el = document.getElementById('ws-' + n); if (el) { el.hidden = ws !== n; if (ws === n) { el.innerHTML = window.NCS_FIT[f](); if (n === 'set') { const q = document.getElementById('nWsum'); if (q) { const sm = Object.values(FIT_W).reduce((a, b) => a + b, 0); q.textContent = '현재 합계 ' + sm; q.className = 'n-wsum ' + (sm === 100 ? 'ok' : 'bad'); } } } } });
    if (ws === 'ncs') { shell(); guardModal(); }
  }
  window.NCS_leave = () => activate('people');
  document.querySelectorAll('[data-ws]').forEach(a => a.onclick = e => { e.preventDefault(); activate(a.dataset.ws); });

  // 순수 계산 함수만 점검용으로 노출 (데이터·개인 점수 없음)
  window.NCS_API = { taskCalc, fitCalc: (job, sc) => fitCalc(job, sc, E.fw), discSim, jobAgg, loadSample: () => { A.taskSample(); }, setTasks: t => { E.tasks = t; }, ranked, integrity };

  // ---------- 인재 프로파일링 화면(개별·비교): 사내 세부직무 16개 기준 적합도 ----------
  // 기준 출처: 직무-성향 적합도 분석표_ver3 '직무요구' (초안). 점수 규칙은 같은 파일의 '설정' 시트 채점 규칙을 따르고, 가중치는 사용자 지정값(강점35·DISC30·다중지능15·MBTI10·에니어그램10)을 씁니다.
  const NF = window.NCS_FIT = { job: null, map: {} };
  const RK = window.NCS_RANK16 || null, CO = window.NCS_COMPANY || { jobs: [], workbook_settings: { bands: { high: .7, mid: .4 } } }, CJ = RK ? RK.jobs : CO.jobs, CJB = Object.fromEntries(CJ.map(j => [j.id, j]));
  const CBAND = RK ? { high: 80, mid: 60 } : { high: Math.round(CO.workbook_settings.bands.high * 100), mid: Math.round(CO.workbook_settings.bands.mid * 100) };
  const K27 = !!(RK && RK.kind === 'ncs27'), VER = RK ? (K27 ? RK.statLabel : '재산정 v1.0') : '기준 초안', SHOWG = RK ? !!RK.showGroup : true, jn = j => j.name.replace(/\(.*\)$/, ''), STAT = j => RK ? (K27 ? RK.statLabel : '재산정 ' + RK.version.split(' ')[2]) : '기준 ' + (j.status || '초안');
  const bandOf = t => t >= CBAND.high ? '높음' : t >= CBAND.mid ? '보통' : '낮음', bandCls = b => b === '높음' ? 'ok' : b === '보통' ? 'review' : 'low';
  const DIAG = [['mbti', 'MBTI'], ['enn', '에니어그램'], ['st', '강점혁명'], ['disc', 'DISC'], ['mi', '다중지능']];
  const MI_ALIAS = { 인간친화: '대인관계' }, miN = n => MI_ALIAS[n] || n, stN = n => ST_ALIAS[n] || n;
  const letters = s => (s || '').replace(/[^A-Z]/g, '');
  // 개인 진단 → 비교용 값
  function pView(p) {
    const a = p.assessments || {}, v = {};
    if (a.mbti && a.mbti.type) v.mbti = a.mbti.type.toUpperCase();
    if (a.enneagram) { v.enn = a.enneagram.main; v.wing = a.enneagram.wing || null; }
    if (a.disc && a.disc.scores) { const o = ['D', 'I', 'S', 'C'].filter(k => a.disc.scores[k] != null).sort((x, y) => a.disc.scores[y] - a.disc.scores[x]); if (o.length >= 2) v.disc = [o[0], o[1]]; }
    if (a.strengths && a.strengths.top) { v.st = a.strengths.top.map(stN); const cnt = {}; a.strengths.top.forEach((n, i) => { const d = STRENGTH_DOMAIN[n] || '기타'; cnt[d] = cnt[d] || { n: 0, first: i }; cnt[d].n++; });
      v.stDomain = Object.keys(cnt).sort((x, y) => cnt[y].n - cnt[x].n || cnt[x].first - cnt[y].first)[0]; }
    if (a.mi && a.mi.ranks) { v.mi = a.mi.ranks.slice(0, 3).map(miN); v.miAll = a.mi.ranks.slice(); }
    if (a.strengths && a.strengths.top) v.stRaw = a.strengths.top.slice();
    return v;
  }
  // 채점 (설정 시트 규칙) — 각 진단 0~100 환산. 입력 없는 진단은 score null (0으로 보지 않음)
  const sk = n => (typeof canonStrength === 'function' && canonStrength(n)) || String(n).replace(/\s/g, ''), mk = n => (typeof canonMi === 'function' && canonMi(n === '자기이해' ? '자기성찰' : n)) || n;
  function cScoreR(p, job) { // 순위표 기반: 직무 순위 → 0~100 환산
    const v = pView(p), r = {};
    if (v.mbti) { const k = job.mbti.indexOf(v.mbti) + 1; if (k) r.mbti = { score: (16 - k) / 15 * 100, rank: k }; }
    if (v.enn != null) { const k = job.enn.indexOf(v.enn) + 1; if (k) r.enn = { score: (9 - k) / 8 * 100, rank: k }; }
    if (v.disc) { const k1 = job.disc.indexOf(v.disc[0]) + 1, k2 = job.disc.indexOf(v.disc[1]) + 1; r.disc = { score: ((4 - k1) / 3 * .7 + (4 - k2) / 3 * .3) * 100, r1: k1, r2: k2 }; }
    if (v.stRaw) { const jk = job.st.slice(0, 10).map(x => sk(x.name)), hit = v.stRaw.filter(n => jk.includes(sk(n))), pts = hit.length * 2; r.st = { score: pts * 10, pts, max: 10, hit }; } // 직무 TOP10 안에 개인 TOP5가 몇 개 들어있는지: 5개 10점·4개 8점…1개 2점
    if (v.miAll && v.miAll.length) { const jr = job.mi.map(mk);  let num = 0, den = 0; v.miAll.forEach((n, i) => { const k = jr.indexOf(mk(n)); if (k < 0) return; const w = 8 - k; num += miScore(i + 1) * w; den += w; }); if (den) r.mi = { score: num / den, hit: v.mi.filter(n => jr.slice(0, 3).includes(mk(n))) }; }
    return r;
  }
  function cScore(p, job) {
    if (RK) return cScoreR(p, job);
    const v = pView(p), r = {};
    if (v.disc) { const pts = v.disc[0] === job.disc[0] ? 2 : v.disc[0] === job.disc[1] ? 1 : 0; r.disc = { score: pts / 2 * 100, pts, max: 2 }; }
    if (v.enn != null) { const pts = job.enn.includes(v.enn) ? 2 : v.wing != null && job.enn.includes(v.wing) ? 1 : 0; r.enn = { score: pts / 2 * 100, pts, max: 2 }; }
    if (v.mbti) { const ks = [['EI', 0], ['SN', 1], ['TF', 2], ['JP', 3]].filter(([k]) => job.mbti[k]), hit = ks.filter(([k, i]) => v.mbti[i] === job.mbti[k]).length;
      r.mbti = ks.length ? { score: hit / ks.length * 100, hit, of: ks.length } : null; }
    if (v.st) { const th = job.stThemes.filter(t => v.st.includes(t)), dm = v.stDomain === job.stDomain ? 1 : 0, pts = th.length + dm; r.st = { score: pts / 6 * 100, pts, max: 6, themes: th, dm }; }
    if (v.mi) { const hit = job.mi.filter(m => v.mi.includes(m)); r.mi = job.mi.length ? { score: Math.min(hit.length / job.mi.length, 1) * 100, hit, of: job.mi.length } : null; }
    return r;
  }
  function ccomp(r) {
    const ks = Object.keys(FIT_W).filter(k => r[k] && r[k].score != null), sw = ks.reduce((s, k) => s + FIT_W[k], 0);
    if (ks.length < 4) return { total: null, sw: 0, ks, insufficient: true }; // 5개 진단 중 2개 이상 없으면 판별 불가
    const total = ks.reduce((s, k) => s + r[k].score * FIT_W[k], 0) / sw; return { total, sw, ks, band: bandOf(total), partial: sw < 100 };
  }
  const ndTxt = c => c && c.insufficient ? '<span class="na">판별 불가</span>' : na;
  function recommend(p) { const rows = CJ.map(j => { const r = cScore(p, j); return { jid: j.id, r, c: ccomp(r) }; }).filter(x => x.c.total != null); rows.sort((x, y) => y.c.total - x.c.total || x.jid.localeCompare(y.jid)); return { rows }; }
  // ----- 현 직무 → 세부직무 매칭: 일치 > 유사(별칭) > 미매칭. 화면에서 직접 바꿀 수 있음 -----
  const ROLE_ALIAS = [['데이터 분석', '경영기획', '분석·보고 업무(정보수집·분석력 요구, 시험분석·상품개발과도 인접)'], ['데이터', '경영기획', '분석·보고 업무'], ['BI', '경영기획', '분석·보고 업무'], ['인재개발', '인사총무', '교육·인사 업무'], ['교육', '인사총무', '교육 업무'], ['채용', '인사총무', '채용 업무'], ['인사', '인사총무', '인사 업무'], ['총무', '인사총무', '총무 업무'], ['노무', '인사총무', '노무 업무'],
    ['브랜드 마케팅', '상품마케팅', '마케팅 업무'], ['마케팅', '상품마케팅', '마케팅 업무'], ['홍보', '상품마케팅', '홍보물·보도자료 업무'], ['영업기획', '홈쇼핑영업', '영업 기획·프로모션 업무(경영기획과 인접)'], ['영업', '영업관리', '영업 지원 업무'],
    ['회계', '재무', '결산·회계 업무'], ['세무', '재무', '세무 업무'], ['자금', '재무', '자금 업무'], ['자재', '구매', '자재·조달 업무'], ['물류', '영업관리', '출고·재고·물류 업무'], ['IT', '전산', 'IT 업무'], ['시스템', '전산', '시스템 업무'],
    ['연구', '상품개발·연구', '연구·개발 업무'], ['개발', '상품개발·연구', '개발 업무'], ['시험', '시험분석', '시험·분석 업무'], ['품질보증', '품질보증', '품질보증 업무'], ['QA', '품질보증', '품질보증 업무'], ['QC', '품질관리', '품질관리 업무'], ['품질', '품질관리', '품질 업무'],
    ['생산계획', '생산기획·지원', '생산 계획 업무'], ['설비', '공무', '설비 업무'], ['기획', '경영기획', '기획 업무']];
  const ROLE_ALIAS27 = [['데이터', '통계조사', '자료 수집·분석 업무'], ['BI', '통계조사', '자료 분석 업무'], ['통계', '통계조사', '통계 업무'], ['인재개발', '인사', '교육·인사 업무'], ['교육', '인사', '교육 업무'], ['채용', '인사', '채용 업무'], ['노무', '노무관리', '노무 업무'], ['브랜드', '마케팅전략기획', '마케팅 업무'], ['마케팅', '마케팅전략기획', '마케팅 업무'], ['영업기획', '마케팅전략기획', '영업 기획 업무'], ['해외영업', '해외영업', '해외영업 업무'], ['홈쇼핑', '통신판매', '홈쇼핑·통신판매 업무'], ['통신판매', '통신판매', '통신판매 업무'], ['쇼핑몰', '전자상거래', '온라인 판매 업무'], ['이커머스', '전자상거래', '온라인 판매 업무'], ['전자상거래', '전자상거래', '전자상거래 업무'], ['매장', '매장판매', '매장 판매 업무'], ['방문판매', '방문판매', '방문판매 업무'], ['영업관리', '일반영업', '영업 업무'], ['영업', '일반영업', '영업 업무'], ['홍보', 'PR', '홍보 업무'], ['광고', '광고', '광고 업무'], ['회계', '회계·감사', '회계 업무'], ['감사', '회계·감사', '감사 업무'], ['세무', '세무', '세무 업무'], ['자금', '자금', '자금 업무'], ['예산', '예산', '예산 업무'], ['재무', '회계·감사', '재무·회계 업무'], ['자재', '자재관리', '자재 업무'], ['구매', '구매관리', '구매 업무'], ['물류', '물류기획', '물류 업무'], ['운송', '운송관리', '운송 업무'], ['수출', '수출입관리', '수출입 업무'], ['품질보증', 'QMQC관리', '품질 업무'], ['품질', 'QMQC관리', '품질 업무'], ['QA', 'QMQC관리', '품질 업무'], ['QC', 'QMQC관리', '품질 업무'], ['생산', '공정관리', '생산 업무'], ['사무', '사무행정', '사무 업무'], ['총무', '총무', '총무 업무'], ['인사', '인사', '인사 업무'], ['기획', '경영기획', '기획 업무']];
  const TEAM_ALIAS27 = [['연구분석', 'QMQC관리', '연구·분석 업무(품질관리와 인접)']];
  function curJob(p, noOv) {
    const role = (p.role || '').trim(), ov = noOv ? null : NF.map[p.id], ex = CJ.find(j => j.name === role || jn(j) === role);
    let m = ex ? { jid: ex.id, kind: 'exact' } : null;
    if (!m && K27) { const tx = [role, (p.team || '').trim()], a = TEAM_ALIAS27.find(([k]) => tx.some(t => t.includes(k))); const j = a && CJ.find(x => jn(x) === a[1]); if (j) m = { jid: j.id, kind: 'similar', why: a[2] }; } // 직무·팀명 둘 다 보는 별칭
    if (!m && role) { const a = (K27 ? ROLE_ALIAS27 : ROLE_ALIAS).find(([k]) => role.includes(k)); const j = a && CJ.find(x => jn(x) === a[1]); if (j) m = { jid: j.id, kind: 'similar', why: a[2] }; }
    if (ov) return { jid: ov, kind: m && ov === m.jid ? m.kind : 'manual', why: m && m.why };
    return m || { jid: null, kind: 'none' };
  }
  const jobSelect = (cur, att) => { const opt = j => `<option value="${j.id}" ${j.id === cur ? 'selected' : ''}>${esc(j.name)}</option>`; return `<select class="n-in" ${att} aria-label="세부직무">${(RK && !SHOWG) ? CJ.map(opt).join('') : [...new Set(CJ.map(j => j.group))].map(g => `<optgroup label="${esc(g)}">${CJ.filter(j => j.group === g).map(opt).join('')}</optgroup>`).join('')}</select>`; };
  const hitTag = (txt, hit) => hit ? `<mark class="n-hit">${esc(txt)}</mark>` : esc(txt);
  const mbtiPat = job => ['EI', 'SN', 'TF', 'JP'].map(k => job.mbti[k] || '•').join(' ');
  const discTxt = d => d.join(' > ');
  // 진단별 기준·개인 결과 문자열 (카드 표·비교 표 공용)
  function critR(job, k) { return k === 'mbti' ? job.mbti.slice(0, 4).join('·') : k === 'enn' ? job.enn.slice(0, 3).join(' · ') + '번' : k === 'st' ? job.st.map(x => esc(x.name)).join('·') : k === 'disc' ? job.disc.join(' > ') : job.mi.slice(0, 3).map(esc).join('·'); }
  function crit(job, k) { if (RK) return critR(job, k); return k === 'mbti' ? mbtiPat(job) : k === 'enn' ? job.enn.map(n => n + '번').join(' · ') : k === 'st' ? esc(job.stDomain) + ' + ' + job.stThemes.map(esc).join('·') : k === 'disc' ? discTxt(job.disc) : job.mi.map(esc).join('·'); }
  function mineR(p, job, r, k) {
    const v = pView(p), q = r[k]; if (q == null) return na;
    if (k === 'mbti') return '<b>' + hitTag(v.mbti, q.rank <= 4) + '</b> · ' + q.rank + '위/16';
    if (k === 'enn') return '<b>' + hitTag(v.enn + '번', q.rank <= 3) + '</b> · ' + q.rank + '위/9';
    if (k === 'st') return v.stRaw.map(t => hitTag(t, q.hit.includes(t))).join('·') + ' <small>(직무 TOP10 안 ' + q.hit.length + '/5개 · ' + q.pts + '/' + q.max + '점)</small>';
    if (k === 'disc') return '<b>' + v.disc.join(' > ') + '</b> <small>(1차 ' + q.r1 + '위 · 2차 ' + q.r2 + '위)</small>';
    return v.mi.map(m => hitTag(m, q.hit.includes(m))).join('·') + ' <small>(상위3 ' + q.hit.length + '/3)</small>';
  }
  function mine(p, job, r, k) {
    if (RK) return mineR(p, job, r, k);
    const v = pView(p), q = r[k]; if (q == null) return na;
    if (k === 'mbti') return `<b>${[...v.mbti].map((c, i) => hitTag(c, job.mbti['EI SN TF JP'.split(' ')[i]] === c)).join('')}</b> · ${q.hit}/${q.of} 일치`;
    if (k === 'enn') return `<b>${hitTag(v.enn + '번', job.enn.includes(v.enn))}</b>${v.wing != null ? ' 날개 ' + hitTag(v.wing + '번', !job.enn.includes(v.enn) && job.enn.includes(v.wing)) : ''}`;
    if (k === 'st') return `${hitTag(v.stDomain, v.stDomain === job.stDomain)} 주영역 · ${v.st.map(t => hitTag(t, job.stThemes.includes(t))).join('·')} <small>(테마 ${q.themes.length}${q.dm ? ' + 영역 1' : ''} = ${q.pts}/6)</small>`;
    if (k === 'disc') return `<b>${v.disc.map((c, i) => hitTag(c, c === job.disc[i])).join(' > ')}</b>`;
    return v.mi.map(m => hitTag(m, job.mi.includes(m))).join('·') + ` <small>(${q.hit.length}/${q.of})</small>`;
  }
  const fmt = t => Math.round(t * 10) / 10;
  NF.card = p => {
    const rec = recommend(p), jid = NF.job || curJob(p).jid || (rec.rows[0] && rec.rows[0].jid) || (CJ[0] && CJ[0].id), job = CJB[jid], r = cScore(p, job), c = ccomp(r);
    const top = rec.rows.slice(0, 5).map(x => `<button type="button" class="n-rec ${x.jid === jid ? 'sel' : ''}" data-ncsrec="${x.jid}"><span><b>${esc(CJB[x.jid].name)}</b></span><span class="n-bdg ${bandCls(x.c.band)}">${x.c.band}</span><em>${fmt(x.c.total)}</em></button>`).join('');
    return `<div class="card n-fitcard"><h3>직무 적합도 <small>${K27 ? 'NCS 세분류 기준' : '사내 세부직무 기준'} · 강점혁명 35 · DISC 30 · 다중지능 15 · MBTI 10 · 에니어그램 10 (%)</small></h3>
      <div class="n-fitcols"><div><div class="n-sub">추천 세부직무 TOP5 <small>(종합 점수 높은 순 · 클릭하면 상세 표시)</small></div><div class="n-reclist">${top}</div></div>
      <div><div class="n-tools2">${jobSelect(jid, 'data-ncsfitjob')}<span class="n-bdg review">${esc(STAT(job))}</span><span class="n-total">종합 ${c.total == null ? (c.insufficient ? '판별 불가 (진단 ' + c.ks.length + '/5)' : '미산정') : fmt(c.total) + ' · ' + c.band}</span></div>
      <table class="ov-table n-table"><tr><th scope="col">진단</th><th scope="col">가중치</th><th scope="col">${esc(job.name)} 기준</th><th scope="col">개인 결과</th><th scope="col">환산</th></tr>${DIAG.map(([k, t]) => `<tr><td class="k">${t}</td><td class="r">${FIT_W[k]}%</td><td>${crit(job, k)}</td><td>${mine(p, job, r, k)}</td><td class="r">${r[k] && r[k].score != null ? fmt(r[k].score) : na}</td></tr>`).join('')}</table></div></div>
      <div class="note">미입력 진단은 입력된 가중치만으로 환산합니다${c.partial ? ' (이번 직무는 ' + c.sw + '% 기준)' : ''}. 높음 ${CBAND.high}점 이상 · 보통 ${CBAND.mid}점 이상. ${K27 ? 'NCS 세분류 ' + CJ.length + '개 직무의 최종 순위표(NCS 능력단위 ' + CJ.reduce((n, j) => n + (j.units ? j.units.length : 0), 0) + '개 기준, 회사 업무분장과 무관한 설계용 가설 모델)이며 공식 검증 전입니다. 순위 환산:' : RK ? '직무 기준은 Big Five 대응 연구와 내부 두 자료의 합의로 산정한 순위표(재산정 v1.0)이며 공식 검증 전입니다. 순위 환산: MBTI·에니어그램은 직무 순위, DISC는 1차 70%·2차 30%, 강점혁명은 직무 TOP10 안에 든 개인 TOP5 개수(1개 2점, 5개 10점 만점), 다중지능은 직무 순위 가중.' : '직무 기준은 업무분장표·역량사전·NCS를 변환표로 해석한 <b>초안</b>이며 고성과자 데이터로 검증 전입니다.'}${RK && !K27 && job.work ? '<br>업무 특성: ' + esc(job.work) + ' · 요구 성향: ' + esc(job.req) : ''} 성향 진단 기반 참고이며 배치·채용·평가의 근거가 아닙니다.</div></div>`; };
  NF.compareCard = (P, COL) => {
    const jid = NF.job || (P[0] && curJob(P[0]).jid) || (CJ[0] && CJ[0].id), job = CJB[jid], rs = P.map(p => cScore(p, job));
    return `<div class="card"><h3>직무 적합도 <small>인재별 진단 결과를 세부직무 기준으로 나란히 · 정렬·합산·순위 없음</small></h3>
      <div class="n-tools2">${jobSelect(jid, 'data-ncsjob')}<span class="n-bdg review">${esc(STAT(job))}</span></div>
      <div class="n-scroll"><table class="ov-table n-table"><tr><th scope="col">${esc(job.name)} 기준</th>${P.map((p, i) => `<th scope="col"><i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${COL[i]};margin-right:4px"></i>${esc(p.name)}</th>`).join('')}</tr>
      ${DIAG.map(([k, t]) => `<tr><td class="k">${t}<br><small>${crit(job, k)}</small></td>${P.map((p, i) => `<td>${mine(p, job, rs[i], k)}${rs[i][k] && rs[i][k].score != null ? `<br><small>${fmt(rs[i][k].score)}점</small>` : ''}</td>`).join('')}</tr>`).join('')}<tr><td class="k">종합 적합도<br><small>가중 종합</small></td>${rs.map(r => { const c = ccomp(r); return `<td>${c.total == null ? na : `<b>${fmt(c.total)}</b> · ${c.band}`}</td>`; }).join('')}</tr><tr><td class="k">추천 세부직무 TOP3<br><small>종합 점수</small></td>${P.map(p => { const rc = recommend(p); return `<td>${rc.rows.slice(0, 3).map(x => `${esc(CJB[x.jid].name)} <small>${fmt(x.c.total)}</small>`).join('<br>')}</td>`; }).join('')}</tr></table></div>
      <div class="note">${resTxt} 인재 간 순위·선별·합격/배치 판단에 사용할 수 없습니다. ${K27 ? '직무 기준은 NCS 세분류 최종 순위표(검증 전)입니다.' : RK ? '직무 기준은 재산정 순위표(검증 전)입니다.' : '직무 기준은 초안(검증 전)입니다.'}</div></div>`; };
  // ----- 성향별 산정 근거 (재산정본의 산정 방식·근거 수준·출처) -----
  const rkLine = (a, f) => a.map((x, i) => (i + 1) + ' ' + f(x)).join(' > ');
  NF.basisPage = () => {
    if (!RK) return NF.basisPageX();
    if (K27) return NF.basisPage27();
    const cur = (typeof current !== 'undefined' && peopleList().find(x => x.id === current)) || null, jid = NF.basisJob || (cur && curJob(cur).jid) || CJ[0].id, job = CJB[jid], b5 = job.big5 || {};
    const lv = { 상: 'hi', 중상: 'mh', 중: 'md', 중하: 'ml', 하: 'lo' }, lvTag = x => '<span class="n-lv n-lv-' + (x === '중' ? 'md' : 'lo') + '">근거 ' + x + '</span>';
    const up = x => x === '상' || x === '중상', dn = x => x === '하' || x === '중하', pick = (x, a, b, n) => up(x) ? a + ' 우대' : dn(x) ? b + ' 우대' : n;
    const TR = { 1: '성실성', 2: '친화성·외향성', 3: '외향성·성실성·정서안정', 4: '개방성·낮은 정서안정·내향', 5: '개방성·내향·낮은 친화성', 6: '낮은 정서안정·성실성', 7: '외향성·개방성·낮은 성실성', 8: '외향성·낮은 친화성·정서안정', 9: '친화성·정서안정' }, DT = { D: '외향성·낮은 친화성', I: '외향성', S: '친화성·내향', C: '성실성·내향' };
    const dom = {}; job.st.slice(0, 7).forEach(x => { const d = STRENGTH_DOMAIN[sk(x.name)] || '기타'; dom[d] = (dom[d] || 0) + 1; });
    const why = {
      mbti: ['성실성 ' + b5.성실성 + ' → ' + pick(b5.성실성, 'J', 'P', 'J/P 영향 작음'), '외향성 ' + b5.외향성 + ' → ' + pick(b5.외향성, 'E', 'I', 'E/I 영향 작음'), '개방성 ' + b5.개방성 + ' → ' + pick(b5.개방성, 'N', 'S', 'S/N 영향 작음'), '친화성 ' + b5.친화성 + ' → ' + pick(b5.친화성, 'F', 'T', 'T/F 영향 작음')].join(' · ') + ' 방향의 대응 점수를 두 자료 합의 순위와 절반씩 합쳐 1위 ' + job.mbti[0] + ', 2위 ' + job.mbti[1] + '.',
      enn: job.enn.slice(0, 3).map((n, i) => (i + 1) + '위 ' + n + '유형(' + TR[n] + ')').join(' · ') + ' — 직무 요구 성실성 ' + b5.성실성 + '·정서안정 ' + b5.정서안정 + '·외향성 ' + b5.외향성 + '·친화성 ' + b5.친화성 + '·개방성 ' + b5.개방성 + '와 대응.' + (b5.정서안정 === '상' && job.enn.indexOf(6) >= 3 ? ' 6유형(핵심 정서 불안)은 정서안정 요구가 높아 순위를 낮춤.' : ''),
      disc: job.disc.slice(0, 2).map((l, i) => (i + 1) + '위 ' + l + '(' + DT[l] + ')').join(' · ') + ' — 직무 요구 성실성 ' + b5.성실성 + '·외향성 ' + b5.외향성 + '·친화성 ' + b5.친화성 + '와 대응, 두 자료 합의 순위와 절반씩 합산.',
      st: '상위 7개 중 두 자료 공통 선정(●) ' + job.st.slice(0, 7).filter(x => x.both).length + '개 · 영역 분포 ' + Object.entries(dom).sort((a, b) => b[1] - a[1]).map(([d, n]) => d + ' ' + n).join(' · ') + ' — 업무 특성 “' + job.work + '”.',
      mi: job.mi.slice(0, 3).map((x, i) => (i + 1) + '위 ' + x).join(' · ') + ' — 두 자료 순위 평균, 업무 특성 “' + job.work + '”과 대응.' };
    const list = (arr, fmtf, hi) => '<ol class="n-rkl">' + arr.map((x, i) => '<li class="' + (i < hi ? 'hl' : '') + '"><span>' + (i + 1) + '</span>' + fmtf(x) + '</li>').join('') + '</ol>';
    const cards = [
      ['MBTI', '중', '1~16위 · 상위 4개가 참고 유형', 'Big Five 대응 점수 50% + 두 자료 합의 순위 50%. E↔외향성, N↔개방성, F↔친화성, J↔성실성으로 대응(정서안정은 대응 지표 없음).', '환산 (16−순위) ÷ 15', list(job.mbti, x => x, 4)],
      ['에니어그램', '약', '1~9위 · 상위 3개 강조', 'Big Five 이론적 근사 점수 50% + 두 자료 합의 순위 50%. 6유형은 정서안정 요구가 높은 직군에서 순위를 낮춤.', '환산 (9−순위) ÷ 8', list(job.enn, x => x + '유형', 3)],
      ['DISC', '약', '1~4위 · 주/보조 ' + esc(job.discPair || ''), 'Big Five 근사 점수 50% + 두 자료 합의 순위 50%. D=외향성·낮은 친화성, I=외향성, S=친화성·내향, C=성실성·내향.', '환산 1차 유형 70% + 2차 유형 30%, 각 (4−순위) ÷ 3', list(job.disc, x => x + ' ' + ({ D: '주도', I: '사교', S: '안정', C: '신중' })[x], 2)],
      ['강점혁명', '약', 'TOP10 · ●두 자료 모두 / ○한쪽만 · 상위 7개 강조', '두 자료 TOP10을 보르다 합산(1위 10점~10위 1점), 동점은 더 높은 개별 순위 우선.', '환산 직무 TOP10 안에 든 개인 TOP5 개수 × 2점 (5개=10점 만점 → 100점)', list(job.st, x => esc(x.name) + '<em>' + (x.both ? '●' : '○') + '</em>', 7)],
      ['다중지능', '약', '1~8위 · 상위 3개 강조', '두 자료 순위 평균(실존지능 제외 8개), 동점은 첫 번째 자료 순.', '환산 개인 순위(1순위 100~8순위 13) × 직무 순위 가중(7~0)', list(job.mi, x => esc(x), 3)]];
    return `<div class="n-basispg"><div class="n-page-head"><h2>직무 기준표 · 산정 근거</h2><p>세부직무별 성향검사 순위와 산정 방식입니다. 통합 재산정 v1.0 (연구 근거 대응 + 내부 두 자료 합의) · 공식 검증 전 기준</p></div>
      <div class="card"><div class="n-jtabs" role="tablist">${SHOWG ? [...new Set(CJ.map(j => j.group))].map(g => '<span class="n-gtag">' + esc(g) + '</span>' + CJ.filter(j => j.group === g).map(j => '<button type="button" role="tab" class="' + (j.id === jid ? 'on' : '') + '" data-basisjob="' + j.id + '">' + esc(j.name) + '</button>').join('')).join('') : CJ.map(j => '<button type="button" role="tab" class="' + (j.id === jid ? 'on' : '') + '" data-basisjob="' + j.id + '">' + esc(j.name) + '</button>').join('')}</div>
        <div class="n-b5"><div><b>${esc(job.name)}</b>${SHOWG ? ' <span class="n-b5c">' + esc(job.group) + '</span> <span class="n-b5c">' + esc(job.dept || '') + '</span>' : ''} · 업무 특성: ${esc(job.work)}</div>${SHOWG && job.core ? '<div>핵심 업무: ' + esc(job.core) + '</div><div class="n-b5row"><b>요구 역량(5개)</b>' + job.comps.map(c => '<span class="n-b5c">' + esc(c) + '</span>').join('') + '</div>' : ''}<div class="n-b5row"><b>요구 성향(Big Five)</b>${['성실성', '정서안정', '외향성', '친화성', '개방성'].map(k => '<span class="n-b5c n-b5-' + (lv[b5[k]] || 'md') + '">' + k + ' <em>' + (b5[k] || '-') + '</em></span>').join('')}</div></div></div>
      <div class="n-rkgrid">${cards.map(([t, l, sub, how, conv, body], ci) => { const k = ['mbti', 'enn', 'disc', 'st', 'mi'][ci]; return '<div class="card n-rkcard"><h3>' + t + ' ' + lvTag(l) + '</h3><div class="n-rksub">' + sub + '</div>' + body + '<div class="n-rkwhy"><b>순위 사유</b> ' + esc(why[k]) + '</div><div class="n-rkhow">' + how + '</div><div class="n-rkconv">' + conv + '</div></div>'; }).join('')}</div>
      ${SHOWG && job.evidence ? NF.evidenceHtml(job) : ''}
      <div class="card"><h3>순위 비교 · 공통 보정 사유 <small>${esc(job.name)}</small></h3><div class="n-cmp"><b>두 기존 자료 대비 1위 변화</b> ${esc(job.cmp || '-')} <small>(① 16개 직군별 직무 적합도 검사 순위 · ② 통합 성향 프로파일링 기준표)</small></div><ul class="n-srcl"><li>강점혁명 테마명은 Gallup 한국어 공식 명칭 34개로 통일했습니다(예: ‘경쟁’→‘승부’).</li><li>다중지능은 가드너의 공인 8개 지능으로 산정하고 ‘실존지능’은 제외했습니다(명칭도 ‘자연친화’·‘대인관계’로 통일).</li><li>MBTI는 16위 전체 순위로 산정하고 상위 4개를 참고 유형으로 표시합니다.</li><li>DISC는 두 자료가 상충하는 직군을 Big Five 대응과 합의로 4개 순위 재산정했습니다.</li><li>애니어그램 6유형은 정서안정 요구가 높은 직군에서 순위를 낮췄고, 상품마케팅의 성실성 요구는 ‘중’에서 ‘중상’으로 보정했습니다.</li></ul></div>
      <div class="card"><h3>출처 · 유의사항</h3><ul class="n-srcl">
        <li>Barrick &amp; Mount (1991) · Barrick, Mount &amp; Judge (2001): Big Five와 직무수행 메타분석 — 성실성은 모든 직종에서 직무성과와 일관되게 관련</li>
        <li>McCrae &amp; Costa (1989): MBTI를 Big Five로 해석 / Hook 외 (2021)·Sutton 외 (2013): 애니어그램 문헌고찰 / DISC–Big Five 대응 정리 / Gallup CliftonStrengths 34 한국어 보고서(공식 테마명) / APA 다중지능 이론의 역사와 현재</li>
        <li>이 순위표는 공식 검사기관이 검증한 직군별 적합도 순위가 아닙니다. 순위가 낮다고 부적합하다는 뜻이 아니라 해당 검사 기준에서 덜 직접적으로 연결된다는 뜻입니다.</li>
        <li>정확성 중심 직군(재무·법무·품질·생산)은 검사만으로 구분이 어려워 직무별 역량 면접과 업무 샘플 평가로 보완해야 합니다. 성향검사는 자기개발과 협업 이해에 쓰고 채용·배치·평가의 단독 기준으로 쓰지 않습니다.</li>
        <li>직무기술서·고성과자 검사 결과·성과 데이터가 쌓이면 Big Five 요구 수준부터 보정해 재계산합니다. (자료: 통합 재산정 v1.0, 2026-12-17)</li></ul></div></div>`;
  };
  NF.basisPage27 = () => {
    const cur = (typeof current !== 'undefined' && peopleList().find(x => x.id === current)) || null, jid = NF.basisJob || (cur && curJob(cur).jid) || CJ[0].id, job = CJB[jid], sm = job.summary || {}, rel = !!NF.relMode, R = job.rel || {};
    const list = (arr, fmtf, hi) => '<ol class="n-rkl">' + arr.map((x, i) => '<li class="' + (i < hi ? 'hl' : '') + '"><span>' + (i + 1) + '</span>' + fmtf(x, i) + '</li>').join('') + '</ol>';
    const DN = { D: '주도', I: '사교', S: '안정', C: '신중' }, tg = (a, n) => a.slice(0, n).map(x => '<span class="n-b5c">' + esc(x.name) + ' <em>' + x.n + '</em></span>').join('');
    const sc = a => (i => a && a[i] != null ? ' <em>' + a[i] + '</em>' : '');
    const cards = rel ? [
      ['MBTI', '상대 1~16위 · 상위 4개 강조', list(R.mbti, x => x, 4), '', '상대순위: 타 직무 평균 대비 이 직무가 특히 더 요구하는 유형'],
      ['에니어그램', '상대 1~9위 · 상위 3개 강조', list(R.enn, x => x + '유형', 3), '', '상대순위 · 직무 배치 검토용'],
      ['DISC', '상대 1~4위', list(R.disc, x => x + ' ' + DN[x], 2), '', '상대순위 · 직무 배치 검토용'],
      ['강점혁명', '상대 TOP10 · 상위 7개 강조', list(R.st.slice(0, 10), x => esc(x), 7), '', '상대순위 · 직무 배치 검토용'],
      ['다중지능', '상대 1~8위 · 상위 3개 강조', list(R.mi, x => esc(x), 3), '', '상대순위 · 직무 배치 검토용']
    ] : [
      ['MBTI', '1~16위 · 괄호는 적합도 점수(0~100) · 상위 4개 강조', list(job.mbti, (x, i) => x + sc(job.mbtiSc)(i), 4), sm.mbti, '환산 (16−순위) ÷ 15'],
      ['에니어그램', '1~9위 · 점수 · 상위 3개 강조', list(job.enn, (x, i) => x + '유형 <i class="n-sm">' + esc(job.ennNames[i] || '') + '</i>' + sc(job.ennSc)(i), 3), sm.enn, '환산 (9−순위) ÷ 8'],
      ['DISC', '1~4위 · 점수 · 주/보조 ' + job.disc.slice(0, 2).join('/'), list(job.disc, (x, i) => x + ' ' + DN[x] + sc(job.discSc)(i), 2), sm.disc, '환산 1차 유형 70% + 2차 유형 30%, 각 (4−순위) ÷ 3'],
      ['강점혁명', '34개 테마 중 TOP10 사용 · 점수 · 상위 7개 강조', list(job.st.slice(0, 10), x => esc(x.name) + (x.sc != null ? ' <em>' + x.sc + '</em>' : ''), 7), sm.st, '환산 직무 TOP10 안에 든 개인 TOP5 개수 × 2점 (5개=10점 만점 → 100점)'],
      ['다중지능', '1~8위 · 점수 · 상위 3개 강조', list(job.mi, (x, i) => esc(x) + sc(job.miSc)(i), 3), sm.mi, '환산 개인 순위(1순위 100~8순위 13) × 직무 순위 가중(7~0)']];
    const units = job.units.map(u => '<tr><td class="k">' + esc(u.code) + '</td><td>' + esc(u.name) + '</td><td>' + esc(u.def) + '</td><td>' + u.traits.map(esc).join('<br>') + '</td><td>' + u.diff.map(esc).join('<br>') + '</td><td>' + u.abilities.map(esc).join('<br>') + '</td></tr>').join('');
    const mode = '<div class="n-jtabs" role="tablist" aria-label="순위 기준"><button type="button" role="tab" class="' + (rel ? '' : 'on') + '" data-relmode="0">절대 순위 · 적합 여부 판단용</button><button type="button" role="tab" class="' + (rel ? 'on' : '') + '" data-relmode="1">상대 순위 · 직무 배치 참고용</button></div>';
    return `<div class="n-basispg"><div class="n-page-head"><h2>직무 기준표 · 산정 근거</h2><p>NCS 세분류 ${CJ.length}개 직무의 성향검사 최종 순위입니다. 출처: ${esc(RK.source)} · 회사 업무분장과 무관한 NCS 자료 기반, 설계용 가설 모델(공식 검증 전)</p></div>
      <div class="card">${mode}<div class="note">${rel ? '상대 순위는 타 직무 평균 대비 “이 직무만 특히 더 요구하는 특성” 기준입니다. 한 직원을 어느 직무로 보낼지 검토할 때 참고하며, 현 직무 적합도 점수 계산에는 쓰지 않습니다.' : '절대 순위는 “이 직무에 어떤 유형이 잘 맞는가” 기준이며 현 직무 적합도 계산에 쓰입니다. 점수는 같은 직무 안에서만 비교하세요(5점 이내는 사실상 비슷).'}</div></div>
      <div class="card"><div class="n-jtabs" role="tablist">${[...new Set(CJ.map(j => j.group))].map(g => '<span class="n-gtag">' + esc(g) + '</span>' + CJ.filter(j => j.group === g).map(j => '<button type="button" role="tab" class="' + (j.id === jid ? 'on' : '') + '" data-basisjob="' + j.id + '">' + esc(j.name) + '</button>').join('')).join('')}</div>
        <div class="n-b5"><div><b>${esc(job.name)}</b> <span class="n-b5c">${esc(job.dae)}</span> <span class="n-b5c">${esc(job.major)}</span> <span class="n-b5c">${esc(job.group)}</span> <span class="n-b5c">능력단위 ${job.units.length}개</span></div>
        <div class="n-b5row"><b>핵심 업무특성</b>${tg(job.traitTally, 3)}</div>
        <div class="n-b5row"><b>차별 업무특성(타 직무 대비)</b>${tg(job.diffTally, 3)}</div>
        <div class="n-b5row"><b>핵심 직업공통능력</b>${tg(job.abilityTally, 3)}</div></div></div>
      <div class="n-rkgrid">${cards.map(([t, sub, body, why, conv]) => '<div class="card n-rkcard"><h3>' + t + '</h3><div class="n-rksub">' + sub + '</div>' + body + (why ? '<div class="n-rkwhy"><b>세분류 종합 Top3</b> ' + esc(why) + '</div>' : '') + '<div class="n-rkconv">' + conv + '</div></div>').join('')}</div>
      <div class="card"><h3>능력단위 근거 <small>${esc(job.name)} · ${job.units.length}개 (업무특성 Top3 · 차별 업무특성 Top3 · 직업공통능력 Top3)</small></h3><div class="n-scroll"><table class="ov-table n-table n-btable"><tr><th scope="col">분류번호</th><th scope="col">능력단위</th><th scope="col">정의</th><th scope="col">핵심 업무특성</th><th scope="col">차별 업무특성</th><th scope="col">핵심 직업공통능력</th></tr>${units}</table></div></div>
      <div class="card"><h3>산정 방식 · 유의사항</h3><ul class="n-srcl">${(RK.method || []).map(m => '<li>' + esc(m) + '</li>').join('')}<li>다중지능의 ‘자연탐구’는 앱 표기에 맞춰 ‘자연친화’로 표기했습니다. 개인 점수 환산식(순위→0~100)은 이 대시보드의 계산 방식이며 원본 파일의 값이 아닙니다.</li><li>순위가 낮다고 부적합하다는 뜻이 아니며 성향 진단은 채용·배치·평가의 단독 근거가 아닙니다.</li></ul></div></div>`;
  };
  document.addEventListener('click', e => { const t = e.target.closest && e.target.closest('[data-relmode]'); if (!t) return; NF.relMode = t.dataset.relmode === '1'; const h = document.getElementById('ws-basis'); if (h) h.innerHTML = NF.basisPage(); });
  NF.evidenceHtml = job => {
    const ev = job.evidence || {}, nrm = t => String(t).split(' ').join('').split('·').join('').split('및').join(''), conv = (CO.convert || []);
    return '<div class="card"><h3>엑셀 직무 기준 · 요구 역량 → 검사 속성 <small>' + esc(job.name) + ' · 업무분장표에서 고른 요구 역량 5개를 변환표로 옮긴 근거 (' + esc(ev.src || job.source || '') + ')</small></h3><div class="n-scroll"><table class="ov-table n-table n-btable"><tr><th scope="col">선정 역량 · 업무 근거</th><th scope="col">DISC</th><th scope="col">애니어그램</th><th scope="col">MBTI</th><th scope="col">강점 테마</th><th scope="col">다중지능</th></tr>'
      + (ev.picks || []).map(p => { const nm = p.split(':')[0].trim(), c = conv.find(x => nrm(x.comp) === nrm(nm)) || {}; return '<tr><td>' + esc(p) + '</td><td>' + esc(c.disc || '-') + '</td><td>' + esc(c.enn || '-') + '</td><td>' + esc(c.mbti || '-') + '</td><td>' + esc(c.st || '-') + '</td><td>' + esc(c.mi || '-') + '</td></tr>'; }).join('')
      + '</table></div><div class="n-cmp">' + (CO.rules || []).map(r => '<div>' + esc(r) + '</div>').join('') + '</div><div class="note">위 변환은 엑셀의 1차 해석이고, 아래 검사별 순위는 이 해석에 Big Five 대응과 내부 두 자료 합의를 더해 재산정한 값입니다.</div></div>'
      + '<div class="card"><h3>NCS · 평가자료 근거 <small>' + esc(job.name) + '</small></h3><ul class="n-srcl"><li>대응 NCS 직무: ' + esc((ev.ncs || []).join(' / ') || '-') + '</li><li>NCS 직업기초능력 상위: ' + esc(ev.basic || '-') + '</li><li>NCS 태도: ' + esc((ev.attitude || []).join(' · ') || '-') + '</li><li>평가자료 직군 역량(참고): ' + esc(ev.evalComps || '-') + ' · 요구 역량과의 겹침 ' + esc(job.overlap || '-') + '</li>' + (ev.remark ? '<li>비고: ' + esc(ev.remark) + '</li>' : '') + '</ul></div>';
  };
  NF.basisPageX = () => {
    const cur = (typeof current !== 'undefined' && peopleList().find(x => x.id === current)) || null, jid = NF.basisJob || (cur && curJob(cur).jid) || CJ[0].id, job = CJB[jid], ev = job.evidence || {};
    const dm = { D: '주도', I: '사교', S: '안정', C: '신중' }, M = job.mbti, mb = [['EI', 'E/I'], ['SN', 'S/N'], ['TF', 'T/F'], ['JP', 'J/P']].map(([k, l]) => l + ' ' + (M[k] || '무관'));
    const nrm = t => String(t).split(' ').join('').split('·').join('').split('및').join(''), picked = new Set((ev.picks || []).map(x => x.split(':')[0].trim())), conv = (CO.convert || []).filter(c => [...picked].some(p => nrm(p) === nrm(c.comp)));
    const tagsOf = a => a.map(x => '<li><span>' + esc(x) + '</span></li>').join('');
    const card = (t, sub, body, how) => '<div class="card n-rkcard"><h3>' + t + '</h3><div class="n-rksub">' + sub + '</div>' + body + '<div class="n-rkhow">' + how + '</div></div>';
    const ol = (arr, fmtf) => '<ol class="n-rkl">' + arr.map((x, i) => '<li class="hl"><span>' + (i + 1) + '</span>' + fmtf(x) + '</li>').join('') + '</ol>';
    return `<div class="n-basispg"><div class="n-page-head"><h2>직무 기준표 · 산정 근거</h2><p>${esc(CO.source || '')} · 기준 상태 ‘초안’ (고성과자 데이터 검증 전)</p></div>
      <div class="card"><div class="n-jtabs" role="tablist">${[...new Set(CJ.map(j => j.group))].map(g => '<span class="n-gtag">' + esc(g) + '</span>' + CJ.filter(j => j.group === g).map(j => '<button type="button" role="tab" class="' + (j.id === jid ? 'on' : '') + '" data-basisjob="' + j.id + '">' + esc(j.name) + '</button>').join('')).join('')}</div>
        <div class="n-b5"><div><b>${esc(job.name)}</b> <span class="n-b5c">${esc(job.group)}</span> <span class="n-b5c">${esc(job.dept || '')}</span></div><div>핵심 업무: ${esc(job.core)}</div>
        <div class="n-b5row"><b>요구 역량(5개)</b>${job.comps.map(c => '<span class="n-b5c">' + esc(c) + '</span>').join('')}</div></div></div>
      <div class="n-rkgrid">${[
        card('DISC', '1·2순위(주/보조)', ol(job.disc, x => x + ' ' + dm[x]), '1차 유형 = 1순위면 2점, 2순위면 1점, 아니면 0점 (만점 2)'),
        card('에니어그램', '적합 유형 1~3', ol(job.enn, x => x + '유형'), '주유형이 적합 유형이면 2점, 날개만 해당하면 1점 (만점 2)'),
        card('MBTI', '지표별 요구 (무관 제외)', '<ul class="n-rkl">' + mb.map(x => '<li class="' + (x.endsWith('무관') ? '' : 'hl') + '"><span></span>' + x + '</li>').join('') + '</ul>', "'무관'이 아닌 지표 중 일치 비율 (만점 1)"),
        card('강점혁명', '핵심영역 + 핵심 테마 5', '<ul class="n-rkl"><li class="hl"><span style="width:auto">영역</span>' + esc(job.stDomain) + '</li></ul>' + ol(job.stThemes, esc), '개인 TOP5와 핵심 테마 겹침 수 + 주영역 일치 1점 (만점 6)'),
        card('다중지능', '핵심 지능', ol(job.mi, esc), '개인 상위 3개와 핵심 지능 겹침 ÷ 핵심 지능 수 × 3 (만점 3)')].join('')}</div>
      <div class="card"><h3>순위 사유 <small>${esc(job.name)} · 업무분장표에서 고른 요구 역량 5개 → 변환표로 검사 속성에 옮긴 결과</small></h3>
        <div class="n-scroll"><table class="ov-table n-table n-btable"><tr><th scope="col">선정 역량 · 업무 근거 (${esc(ev.src || job.source || '')})</th><th scope="col">DISC</th><th scope="col">애니어그램</th><th scope="col">MBTI</th><th scope="col">강점 테마</th><th scope="col">다중지능</th></tr>
        ${(ev.picks || []).map(p => { const nm = p.split(':')[0].trim(), c = conv.find(x => nrm(x.comp) === nrm(nm)) || {}; return '<tr><td>' + esc(p) + '</td><td>' + esc(c.disc || '-') + '</td><td>' + esc(c.enn || '-') + '</td><td>' + esc(c.mbti || '-') + '</td><td>' + esc(c.st || '-') + '</td><td>' + esc(c.mi || '-') + '</td></tr>'; }).join('')}</table></div>
        <div class="n-cmp">${(CO.rules || []).map(r => '<div>' + esc(r) + '</div>').join('')}</div></div>
      <div class="card"><h3>근거 자료</h3><ul class="n-srcl">
        <li>기준 출처: ${esc(job.source || '')} · 상태 ${esc(job.status || '초안')}</li>
        <li>대응 NCS 직무: ${esc((ev.ncs || []).join(' / ') || '-')}</li>
        <li>NCS 직업기초능력 상위: ${esc(ev.basic || '-')}</li>
        <li>NCS 태도: ${esc((ev.attitude || []).join(' · ') || '-')}</li>
        <li>평가자료 직군 역량(참고): ${esc(ev.evalComps || '-')} · 요구 역량과의 겹침 ${esc(job.overlap || '-')}</li>
        ${ev.remark ? '<li>비고: ' + esc(ev.remark) + '</li>' : ''}
        <li>변환표는 해석입니다. 고성과자 데이터로 검증한 뒤 상태를 ‘확정’으로 바꾸고, 이 기준을 바꾸면 직무요구 값은 다시 계산해야 합니다. 성향검사는 배치·육성 참고용이며 평가·채용의 단독 근거가 아닙니다.</li></ul></div></div>`;
  };
  document.addEventListener('click', e => { const t = e.target.closest && e.target.closest('[data-basisjob]'); if (!t) return; NF.basisJob = t.dataset.basisjob; const h = document.getElementById('ws-basis'); if (h) h.innerHTML = NF.basisPage(); });
  // ----- 개별 프로파일 상단: 기본정보 옆 적합도 % + (위) 직무 부합 기준 / (아래) 개인 기준 -----
  window.header = function (p) {
    const a = p.assessments, done = ASSESSMENTS.filter(x => a[x.key]), rec = recommend(p), cj = curJob(p), auto = curJob(p, true), jid = cj.jid || (rec.rows[0] && rec.rows[0].jid) || (CJ[0] && CJ[0].id), job = CJB[jid], r = cScore(p, job), c = ccomp(r), v = pView(p);
    const key = (label, big) => `<div class="key"><b>${label}</b><span class="big">${big}</span></div>`;
    const jobRow = RK ? [key('핵심 강점', job.st.slice(0, 7).map(x => esc(x.name)).join('·')), key('MBTI', crit(job, 'mbti')), key('애니어그램', crit(job, 'enn')), key('DISC', job.disc.join(' > ')), key('다중지능', crit(job, 'mi'))] : [key('핵심 강점', esc(job.stDomain) + '<br>' + job.stThemes.map(esc).join('·')), key('MBTI', mbtiPat(job)), key('애니어그램', crit(job, 'enn')), key('DISC', crit(job, 'disc')), key('다중지능', crit(job, 'mi'))];
    const jkS = RK ? job.st.slice(0, 7).map(x => sk(x.name)) : [], jkM = RK ? job.mi.slice(0, 3).map(mk) : [];
    const myRowR = RK ? [key('핵심 강점', v.stRaw ? v.stRaw.map(t => hitTag(t, jkS.includes(sk(t)))).join('·') : '-'), key('MBTI', v.mbti ? hitTag(v.mbti, job.mbti.indexOf(v.mbti) < 4) : '-'), key('애니어그램', v.enn != null ? hitTag(v.enn + '번', job.enn.indexOf(v.enn) < 3) : '-'), key('DISC', v.disc ? v.disc.map((ch, i) => hitTag(ch, ch === job.disc[i])).join(' > ') : '-'), key('다중지능', v.mi ? v.mi.map(m => hitTag(m, jkM.includes(mk(m)))).join('·') : '-')] : null;
    const myRow = myRowR || [key('핵심 강점', v.st ? hitTag(v.stDomain, v.stDomain === job.stDomain) + '<br>' + v.st.map(t => hitTag(t, job.stThemes.includes(t))).join('·') : '-'),
      key('MBTI', v.mbti ? [...v.mbti].map((ch, i) => hitTag(ch, job.mbti[['EI', 'SN', 'TF', 'JP'][i]] === ch)).join(' ') : '-'),
      key('애니어그램', v.enn != null ? hitTag(v.enn + '번', job.enn.includes(v.enn)) + (v.wing != null ? ' w' + hitTag(v.wing, !job.enn.includes(v.enn) && job.enn.includes(v.wing)) : '') : '-'),
      key('DISC', v.disc ? v.disc.map((ch, i) => hitTag(ch, ch === job.disc[i])).join(' > ') : '-'),
      key('다중지능', v.mi ? v.mi.map(m => hitTag(m, job.mi.includes(m))).join('·') : '-')];
    const recs = rec.rows.filter(x => x.jid !== jid).slice(0, 3), recHtml = recs.length ? `<div class="n-hrec"><span>추천 직무</span>${recs.map((x, i) => `<button type="button" data-ncsmap-set="${x.jid}" title="이 직무 기준으로 보기">${i + 1} ${esc(CJB[x.jid].name)} <b>${Math.round(x.c.total)}%</b></button>`).join('')}</div>` : '';
    const viewing = !!NF.map[p.id] && NF.map[p.id] !== auto.jid;
    const pct = c.total == null ? (c.insufficient ? `<b class="n-nd">판별 불가</b><span class="n-bdg low">진단 ${c.ks.length}/5</span>` : `<b>-</b>`) : `<b>${Math.round(c.total)}<i>%</i></b><span class="n-bdg ${bandCls(c.band)}">${c.band}</span>`;
    return `<div class="grid row1 n-hdr">
    <div class="card profile">${avatar(p)}<div>
      <h2>${esc(p.name)}<span class="pg">${esc(p.grade)}</span></h2>
      <p>${p.org ? esc(p.org) + ' · ' : ''}${esc(p.dept)} · ${esc(p.team)}</p><p>현재 직무 <b>${esc(p.role)}</b></p><p>재직 ${esc(p.tenure)}</p>
      <div class="chips">${p.tags.map(t => `<span class="chip ${t.includes('없음') ? '' : 'ok'}">${esc(t)}</span>`).join('')}<span class="chip">검사 ${done.length}/${ASSESSMENTS.length}</span></div></div>
      <div class="n-bigfit" title="성향 진단 가중 종합(강점혁명 35·DISC 30·다중지능 15·MBTI 10·에니어그램 10) · ${VER} · 참고용"><small>${c.insufficient ? '직무 적합도 (진단 2개 이상 없음)' : viewing ? esc(job.name) + ' 기준 적합도 (추천 직무 보기)' : auto.jid ? '현 직무 적합도' : '추천 1위 기준 (현 직무 미매칭)'}</small>${pct}<div class="n-curjob"><span>현재 직무</span><b>${esc(auto.jid ? CJB[auto.jid].name : (p.role || '미입력'))}</b></div><small class="n-mapn">${viewing ? '추천 직무 기준으로 보는 중' : auto.kind === 'exact' ? '직무명 일치' : auto.kind === 'similar' ? esc('“' + p.role + '” → ' + CJB[auto.jid].name + ' 유사 매칭 (' + auto.why + ') · 확인 필요') : '직무명과 맞는 세부직무 없음 · 추천 1위 기준'}</small>${viewing ? '<button type="button" class="n-back" data-ncsmap-reset="1">↩ 현재 직무로 돌아가기</button>' : ''}${recHtml}</div></div>
    <div class="card"><div class="n-rowcap">${esc(job.name)} 직무 부합 기준 <small>(${SHOWG ? esc(job.group) + ' · ' : ''}${esc(STAT(job))})</small></div><div class="keys">${jobRow.join('')}</div>
      <div class="n-rowcap">${esc(p.name)}의 기준 <small>(노란 표시 = 일치)</small></div><div class="keys">${myRow.join('')}</div></div></div>`;
  };
  document.addEventListener('click', e => { const rs = e.target.closest && e.target.closest('[data-ncsmap-reset]'); if (rs) { delete NF.map[current]; NF.job = null; window.renderProfile && renderProfile(); return; } const m = e.target.closest && e.target.closest('[data-ncsmap-set]'); if (m) { NF.map[current] = m.dataset.ncsmapSet; NF.job = null; window.renderProfile && renderProfile(); return; } const b = e.target.closest && e.target.closest('[data-ncsrec]'); if (b) { NF.job = b.dataset.ncsrec; window.renderProfile && renderProfile(); } });
  document.addEventListener('change', e => { const t = e.target;
    if (t.dataset && 'ncsfitjob' in t.dataset) { NF.job = t.value; window.renderProfile && renderProfile(); }
    if (t.dataset && 'ncsmap' in t.dataset) { NF.map[current] = t.value; NF.job = null; window.renderProfile && renderProfile(); }
  });

  // ===== 추가 페이지: 인원 × 직무 표 / 성과 사분면 / 적합도 설정 (사이드바 링크가 있는 화면에서만 사용) =====
  const WNAME = { st: '강점혁명', disc: 'DISC', mi: '다중지능', mbti: 'MBTI', enn: '에니어그램' }, WKEY = 'hemily_fit_weights_v1';
  const WPRESET = { '지정값': { st: 35, disc: 30, mi: 15, mbti: 10, enn: 10 }, '엑셀 설정값': { st: 30, disc: 20, mi: 20, mbti: 15, enn: 15 } };
  NF.hist = [];
  if (document.getElementById('ws-set')) { try { const sv = JSON.parse(localStorage.getItem(WKEY) || 'null'); if (sv && sv.w) { Object.assign(FIT_W, sv.w); if (sv.band) { CBAND.high = sv.band.high; CBAND.mid = sv.band.mid; } NF.hist = sv.hist || []; } } catch (e) { } }
  const nowStr2 = () => new Date().toLocaleString('ko-KR', { hour12: false });
  NF.settingsPage = () => `<div class="n-basispg"><div class="n-page-head"><h2>적합도 설정</h2><p>종합 적합도의 가중치와 등급 구간입니다. 바꾸면 프로파일·인원×직무 표·성과 사분면에 모두 반영됩니다. 변경자와 사유를 남깁니다.</p></div>
    <div class="card"><h3>가중치 <small>합계 100</small> <span class="n-wsum" id="nWsum"></span></h3>
      <div class="n-wgrid">${Object.keys(WNAME).map(k => `<label>${WNAME[k]}<input type="number" min="0" max="100" step="1" class="n-in" data-wset="${k}" value="${FIT_W[k]}"> %</label>`).join('')}</div>
      <div class="n-wpre">프리셋: ${Object.keys(WPRESET).map(n => `<button type="button" class="n-btn" data-wpre="${esc(n)}">${esc(n)}</button>`).join('')}</div>
      <h3 style="margin-top:14px">등급 구간 <small>종합 점수 기준</small></h3>
      <div class="n-wgrid"><label>높음 이상 <input type="number" min="0" max="100" class="n-in" id="nBhi" value="${CBAND.high}"> 점</label><label>보통 이상 <input type="number" min="0" max="100" class="n-in" id="nBmid" value="${CBAND.mid}"> 점</label></div>
      <div class="n-wgrid" style="margin-top:10px"><label>변경자 <input class="n-in" id="nWby" placeholder="이름"></label><label style="flex:1">변경 사유 <input class="n-in" id="nWwhy" style="width:100%" placeholder="예: 고성과자 검증 결과 반영"></label></div>
      <div style="margin-top:10px"><button type="button" class="n-btn pri" id="nWsave">저장</button> <span class="n-wmsg" id="nWmsg"></span></div>
      <div class="note">입력이 없는 진단은 입력된 가중치만으로 다시 환산합니다. 이 설정은 이 브라우저에만 저장되며(개인 정보 없음) 외부로 전송되지 않습니다.</div></div>
    <div class="card"><h3>변경 이력</h3>${NF.hist.length ? `<table class="ov-table n-table"><tr><th>일시</th><th>변경자</th><th>내용</th><th>사유</th></tr>${NF.hist.slice().reverse().map(h => `<tr><td>${esc(h.t)}</td><td>${esc(h.by)}</td><td>${esc(h.text)}</td><td>${esc(h.why)}</td></tr>`).join('')}</table>` : '<div class="pending">변경 이력이 없습니다. (현재 값은 초기 설정)</div>'}</div></div>`;
  const wSumUpd = () => { const el = document.getElementById('nWsum'); if (!el) return; const s = [...document.querySelectorAll('[data-wset]')].reduce((t, i) => t + (Number(i.value) || 0), 0); el.textContent = '현재 합계 ' + s; el.className = 'n-wsum ' + (s === 100 ? 'ok' : 'bad'); };
  document.addEventListener('input', e => { if (e.target.dataset && e.target.dataset.wset) wSumUpd(); });
  document.addEventListener('click', e => {
    const pre = e.target.closest && e.target.closest('[data-wpre]'); if (pre) { const w = WPRESET[pre.dataset.wpre]; Object.keys(w).forEach(k => { const i = document.querySelector('[data-wset="' + k + '"]'); if (i) i.value = w[k]; }); wSumUpd(); return; }
    if (!(e.target.id === 'nWsave')) return;
    const w = {}; document.querySelectorAll('[data-wset]').forEach(i => { w[i.dataset.wset] = Number(i.value); });
    const sum = Object.values(w).reduce((a, b) => a + b, 0), hi = Number(document.getElementById('nBhi').value), mid = Number(document.getElementById('nBmid').value), by = document.getElementById('nWby').value.trim(), why = document.getElementById('nWwhy').value.trim(), msg = document.getElementById('nWmsg');
    const err = Object.values(w).some(v => !(v >= 0 && v <= 100)) ? '가중치는 0~100이어야 합니다' : sum !== 100 ? '가중치 합계가 100이어야 합니다 (현재 ' + sum + ')' : !(hi > mid && mid >= 0) ? '구간은 높음 > 보통 ≥ 0 이어야 합니다' : (!by || !why) ? '변경자와 변경 사유를 입력하세요' : '';
    if (err) { msg.textContent = '저장 거부: ' + err; msg.className = 'n-wmsg bad'; return; }
    const before = Object.keys(WNAME).map(k => WNAME[k] + ' ' + FIT_W[k]).join(' · ') + ' / 높음 ' + CBAND.high + ' 보통 ' + CBAND.mid;
    Object.assign(FIT_W, w); CBAND.high = hi; CBAND.mid = mid;
    NF.hist.push({ t: nowStr2(), by, why, text: Object.keys(WNAME).map(k => WNAME[k] + ' ' + FIT_W[k]).join(' · ') + ' / 높음 ' + hi + ' 보통 ' + mid + ' (이전: ' + before + ')' });
    try { localStorage.setItem(WKEY, JSON.stringify({ w: Object.assign({}, FIT_W), band: { high: hi, mid }, hist: NF.hist })); } catch (er) { }
    document.getElementById('ws-set').innerHTML = NF.settingsPage(); wSumUpd(); const m2 = document.getElementById('nWmsg'); m2.textContent = '저장했습니다'; m2.className = 'n-wmsg ok'; window.renderProfile && renderProfile();
  });
  // ----- 인원 × 직무 전체 표 (정렬·선별·순위 없음) -----
  NF.matrixPage = () => {
    const ppl = peopleList(); if (!ppl.length) return '<div class="n-basispg"><div class="card"><div class="pending">인원 데이터가 없습니다.</div></div></div>';
    const rows = ppl.map(p => { const cj = curJob(p); return `<tr><td class="k"><b>${esc(p.name)}</b><br><small>${esc(p.role || '')}${cj.jid ? ' → ' + esc(CJB[cj.jid].name) + (cj.kind === 'exact' ? '' : ' (유사)') : ' (미매칭)'}</small></td>${CJ.map(j => { const c = ccomp(cScore(p, j)); const cls = c.total == null ? '' : bandCls(c.band); return `<td class="n-mx ${cls} ${cj.jid === j.id ? 'cur' : ''}" title="${esc(j.name)} · ${c.total == null ? '미산정' : c.band}">${c.total == null ? '-' : Math.round(c.total)}</td>`; }).join('')}</tr>`; }).join('');
    return `<div class="n-basispg"><div class="n-page-head"><h2>인원 × 직무 적합도 표</h2><p>인원 입력 순서대로, 16개 세부직무 전체에 대한 종합 적합도(%)입니다. 정렬·순위·선별을 하지 않으며, 굵은 테두리는 현 직무(매칭)입니다.</p></div>
      <div class="card"><div class="n-scroll"><table class="ov-table n-table n-mxt"><tr><th scope="col">인원</th>${CJ.map(j => `<th scope="col" class="n-mxh">${esc(j.name)}${!SHOWG ? '' : '<br><small>' + esc(j.group) + '</small>'}</th>`).join('')}</tr>${rows}</table></div>
      <div class="n-leg"><span class="n-bdg ok">높음 ${CBAND.high}점 이상</span> <span class="n-bdg review">보통 ${CBAND.mid}점 이상</span> <span class="n-bdg low">낮음</span></div>
      <div class="note">${resTxt} 인재 간 순위·선별·합격/배치 판단에 사용할 수 없습니다. 직무 기준은 초안(검증 전)이며 가중치는 ‘적합도 설정’을 따릅니다.</div></div></div>`;
  };
  // ----- 성과 사분면 (3년 평가등급 입력, 화면 메모리 전용·저장 없음) -----
  NF.perf = {}; NF.qs = { fit: 50, perf: 3.5 };
  const GRADE = { S: 5, A: 4, B: 3, C: 2, D: 1 }, QY = ['2024', '2025', '2026'];
  const QUAD = { '핵심 인재': ['적합도 높음 · 성과 높음', '유지·핵심인재 관리, 후임 육성 역할 부여'], '육성 필요': ['적합도 높음 · 성과 낮음', '역량·업무환경 점검, 코칭과 교육 지원'], '직무기준 재검토': ['적합도 낮음 · 성과 높음', '이 사람의 프로파일을 직무요구 기준에 반영할지 검토'], '재배치 검토': ['적합도 낮음 · 성과 낮음', '면담 후 더 적합한 부서로의 배치 검토'] };
  function quadOf(p) {
    const cj = curJob(p), g = (NF.perf[p.id] || []).filter(Boolean), avg = g.length ? g.reduce((s, x) => s + GRADE[x], 0) / g.length : null;
    const c = cj.jid ? ccomp(cScore(p, CJB[cj.jid])) : { total: null }; let q = null, trend = '-';
    if (g.length >= 2) { const d = GRADE[g[g.length - 1]] - GRADE[g[0]]; trend = d > 0 ? '▲ 상승' : d < 0 ? '▼ 하락' : '― 유지'; }
    if (avg != null && c.total != null) q = (c.total >= NF.qs.fit ? '적합 높음' : '적합 낮음') && ((c.total >= NF.qs.fit ? (avg >= NF.qs.perf ? '핵심 인재' : '육성 필요') : (avg >= NF.qs.perf ? '직무기준 재검토' : '재배치 검토')));
    return { cj, avg, c, q, trend };
  }
  NF.quadPage = () => {
    const ppl = peopleList(), rs = ppl.map(p => ({ p, r: quadOf(p) })), cnt = k => rs.filter(x => x.r.q === k).length;
    const sel = (p, i) => `<select class="n-in" data-perf="${esc(p.id)}|${i}"><option value="">-</option>${Object.keys(GRADE).map(g => `<option ${(NF.perf[p.id] || [])[i] === g ? 'selected' : ''}>${g}</option>`).join('')}</select>`;
    return `<div class="n-basispg"><div class="n-page-head"><h2>성과 사분면</h2><p>종합 적합도(현 직무 기준)와 3년 평가등급 평균으로 분류합니다. 입력한 평가등급은 이 화면 메모리에만 있고 저장·전송되지 않으며, 새로고침하면 사라집니다.</p></div>
      <div class="card"><div class="n-wgrid"><label>적합도 기준 <input type="number" class="n-in" id="nQfit" value="${NF.qs.fit}"> 점 이상 = 높음</label><label>성과 기준 <input type="number" step="0.1" class="n-in" id="nQperf" value="${NF.qs.perf}"> (3년 평균 이상 = 높음 · S5 A4 B3 C2 D1)</label></div></div>
      <div class="n-quad">${Object.keys(QUAD).map(k => `<div class="card n-qcell"><h3>${k} <small>${QUAD[k][0]}</small></h3><b class="n-qn">${cnt(k)}</b><div class="n-qwho">${rs.filter(x => x.r.q === k).map(x => esc(x.p.name)).join(' · ') || '-'}</div><div class="n-rkhow">${QUAD[k][1]}</div></div>`).join('')}</div>
      <div class="card"><div class="n-scroll"><table class="ov-table n-table"><tr><th>인원</th><th>현 직무(매칭)</th><th>적합도</th>${QY.map(y => `<th>${y} 등급</th>`).join('')}<th>3년 평균</th><th>추세</th><th>사분면</th></tr>
      ${rs.map(({ p, r }) => `<tr><td class="k"><b>${esc(p.name)}</b></td><td>${r.cj.jid ? esc(CJB[r.cj.jid].name) : '<span class="na">미매칭</span>'}</td><td>${r.c.total == null ? ndTxt(r.c) : Math.round(r.c.total) + '%'}</td>${QY.map((y, i) => `<td>${sel(p, i)}</td>`).join('')}<td>${r.avg == null ? na : (Math.round(r.avg * 10) / 10).toFixed(1)}</td><td>${r.trend}</td><td>${r.q ? `<b>${r.q}</b>` : na}</td></tr>`).join('')}</table></div>
      <div class="note">검사 결과와 평가등급의 조합은 배치·육성 참고용입니다. 평가나 불이익의 근거로 쓰지 말고, 활용 목적을 알리고 동의를 받아 두세요. 등급은 3년 중 입력한 만큼만 평균하며 1~2개만 입력해도 계산됩니다.</div></div></div>`;
  };
  document.addEventListener('change', e => {
    const t = e.target; if (!t.dataset) return;
    if (t.dataset.perf) { const [pid, i] = t.dataset.perf.split('|'); const a = NF.perf[pid] || (NF.perf[pid] = ['', '', '']); a[Number(i)] = t.value; const h = document.getElementById('ws-quad'); if (h) h.innerHTML = NF.quadPage(); return; }
    if (t.id === 'nQfit' || t.id === 'nQperf') { const v = Number(t.value); if (t.id === 'nQfit' && v >= 0 && v <= 100) NF.qs.fit = v; if (t.id === 'nQperf' && v >= 1 && v <= 5) NF.qs.perf = v; const h = document.getElementById('ws-quad'); if (h) h.innerHTML = NF.quadPage(); }
  });

  // ---------- 조직도: 현재 조직 / 유형 검사 기반 제안 조직 ----------
  const ogN = s => String(s || '').replace(/\s+/g, ' ').trim(), ogDept = s => ogN(s).replace(/\(.*?\)/g, '').trim() || '(본부 미지정)', ogTeam = s => ogN(s).replace(/\(.*?\)/g, '').trim();
  const EXR = { '이사': 1, '상무이사': 2, '상무': 2, '전무이사': 3, '전무': 3, '부사장': 4, '사장': 5 }, pgNo = p => +((/PG\s*(\d+)/i.exec(p.grade || '') || [])[1] || 0), isCeo = p => /대표/.test(p.grade || ''), exRank = p => EXR[ogN(p.grade)] || 0;
  const ogBox = (title, lines, cnt, cls) => '<div class="og-b ' + (cls || '') + '"><div class="og-h">' + esc(title) + (cnt != null ? '<i class="og-c">' + cnt + '</i>' : '') + '</div>' + lines.map(l => '<div class="og-l">' + l + '</div>').join('') + '</div>';
  const ogTree = node => '<li>' + node.html + (node.kids && node.kids.length ? '<ul>' + node.kids.map(ogTree).join('') + '</ul>' : '') + '</li>';
  const ogCeo = P => { const c = P.filter(isCeo); return { html: ogBox('대표이사', c.length ? c.map(p => '<b>' + esc(ogN(p.name)) + '</b>') : ['<span class="na">미지정</span>'], P.length, 'og-top') }; };
  function orgCurrent(P) {
    const body = P.filter(p => !isCeo(p)), depts = [...new Set(body.map(p => ogDept(p.dept)))];
    const kids = depts.map(d => {
      const m = body.filter(p => ogDept(p.dept) === d), ex = m.filter(p => exRank(p)).sort((a, b) => exRank(b) - exRank(a)), head = ex[0] || m.filter(p => pgNo(p)).sort((a, b) => pgNo(b) - pgNo(a))[0], rest = m.filter(p => p !== head), teams = [...new Set(rest.map(p => ogTeam(p.team)))];
      const noTeam = rest.filter(p => !ogTeam(p.team)), tk = teams.filter(Boolean).map(t => { const tm = rest.filter(p => ogTeam(p.team) === t); return { html: ogBox(t, tm.map(p => esc(ogN(p.name)) + ' <small>' + esc(p.grade || '') + '</small>'), tm.length, 'og-team') }; });
      const lines = (head ? ['<b>' + esc(ogN(head.name)) + '</b> <small>' + esc(head.grade) + '</small>'] : ['<span class="na">본부장 미지정</span>']).concat(noTeam.map(p => esc(ogN(p.name)) + ' <small>' + esc(p.grade || '') + '</small>'));
      return { html: ogBox(d, lines, m.length, 'og-dept'), kids: tk };
    });
    return { ...ogCeo(P), kids };
  }
  function orgProposed(P) {
    const body = P.filter(p => !isCeo(p)), ok = [], nd = [];
    body.forEach(p => { const rec = recommend(p); if (rec.rows.length) ok.push({ p, x: rec.rows[0] }); else nd.push(p); });
    const majors = [...new Set(CJ.map(j => K27 ? j.major : j.group))].filter(mj => ok.some(o => (K27 ? CJB[o.x.jid].major : CJB[o.x.jid].group) === mj));
    const kids = majors.map(mj => {
      const inM = ok.filter(o => (K27 ? CJB[o.x.jid].major : CJB[o.x.jid].group) === mj), groups = [...new Set(CJ.filter(j => K27).map(j => j.group))].filter(g => inM.some(o => CJB[o.x.jid].group === g));
      const tk = (K27 ? groups : [mj]).map(g => { const tm = K27 ? inM.filter(o => CJB[o.x.jid].group === g) : inM; return { html: ogBox(g, tm.map(o => esc(ogN(o.p.name)) + ' <small>' + esc(CJB[o.x.jid].name) + ' · ' + Math.round(o.x.c.total) + '%</small>'), tm.length, 'og-team') }; });
      return { html: ogBox(mj, [(K27 ? CJ.find(j => j.major === mj).dae : '직무군')].map(esc), inM.length, 'og-dept'), kids: tk };
    });
    if (nd.length) kids.push({ html: ogBox('판별 불가', nd.map(p => esc(ogN(p.name)) + ' <small>검사 ' + Object.keys(p.assessments || {}).length + '/5</small>'), nd.length, 'og-nd') });
    return { node: { ...ogCeo(P), kids }, ok, nd };
  }
  const pOrg = p => ogN(p.org) || '(기관 미지정)';
  NF.orgPage = () => {
    const P = peopleList(), tab = NF.orgTab || 'now', orgs = [...new Set(P.map(pOrg))], sel = orgs.includes(NF.orgSel) ? NF.orgSel : 'all', show = sel === 'all' ? orgs : [sel];
    const tabs = '<div class="n-jtabs" role="tablist"><button type="button" role="tab" class="' + (tab === 'now' ? 'on' : '') + '" data-orgtab="now">현재 조직도</button><button type="button" role="tab" class="' + (tab === 'fit' ? 'on' : '') + '" data-orgtab="fit">유형 검사 기반 제안 조직도</button></div>'
      + (orgs.length > 1 ? '<div class="n-jtabs" role="tablist" aria-label="기관" style="margin-top:8px"><span class="n-gtag">기관</span><button type="button" role="tab" class="' + (sel === 'all' ? 'on' : '') + '" data-orgsel="all">전체 (' + orgs.length + '개)</button>' + orgs.map(o => '<button type="button" role="tab" class="' + (sel === o ? 'on' : '') + '" data-orgsel="' + esc(o) + '">' + esc(o) + ' <small>' + P.filter(p => pOrg(p) === o).length + '명</small></button>').join('') + '</div>' : '');
    const banner = (o, n) => '<div class="og-org"><b>' + esc(o) + '</b><small>' + n + '명</small></div>';
    let body;
    if (tab === 'now') body = show.map(o => { const sub = P.filter(p => pOrg(p) === o); return '<div class="card">' + banner(o, sub.length) + '<div class="og"><ul>' + ogTree(orgCurrent(sub)) + '</ul></div></div>'; }).join('')
      + '<div class="card"><div class="note">기관(CSV의 <b>기관</b> 열)별로 나누고, 직급이 대표이사인 사람을 최상단에 둔 뒤 본부(괄호 표기 제외)·팀 열 기준으로 구성했습니다. 본부 박스의 이름은 해당 본부의 최고 임원 직급자이고, 임원이 없으면 PG 숫자가 가장 큰 사람입니다(실제 직책과 다를 수 있음). 팀 열이 비어 있으면 본부 박스에 바로 표시합니다. 기관 열이 비어 있으면 “(기관 미지정)”으로 묶입니다.</div></div>';
    else {
      const prs = show.map(o => ({ o, pr: orgProposed(P.filter(p => pOrg(p) === o)) })), ok = prs.flatMap(({ o, pr }) => pr.ok.map(r => ({ ...r, o }))), nd = prs.reduce((n, { pr }) => n + pr.nd.length, 0), multi = orgs.length > 1;
      const rows = ok.map(({ p, x, o }) => { const cj = curJob(p), same = cj.jid === x.jid; return '<tr><td class="k"><b>' + esc(ogN(p.name)) + '</b><br><small>' + esc(p.grade || '') + '</small></td>' + (multi ? '<td>' + esc(o) + '</td>' : '') + '<td>' + esc(ogDept(p.dept)) + (ogTeam(p.team) ? ' · ' + esc(ogTeam(p.team)) : '') + '<br><small>' + esc(p.role || '직무 미입력') + (cj.jid ? ' → ' + esc(CJB[cj.jid].name) : '') + '</small></td><td><b>' + esc(CJB[x.jid].name) + '</b><br><small>' + esc(CJB[x.jid].group) + '</small></td><td class="r">' + Math.round(x.c.total) + '% <span class="n-bdg ' + bandCls(x.c.band) + '">' + x.c.band + '</span></td><td>' + (!cj.jid ? '<span class="na">현 직무 미매칭</span>' : same ? '현 직무와 동일' : '직무 변경 검토') + '</td></tr>'; }).join('');
      body = prs.map(({ o, pr }) => '<div class="card">' + banner(o, P.filter(p => pOrg(p) === o).length) + '<div class="og"><ul>' + ogTree(pr.node) + '</ul></div></div>').join('')
        + '<div class="card"><div class="note">각 인원을 <b>같은 기관 안에서</b> 종합 적합도 1위 직무에 배치해 ' + (K27 ? '중분류 › 소분류' : '직무 계열') + ' 순으로 묶은 <b>참고용</b> 제안입니다. 5개 진단 중 2개 이상 없는 인원은 <b>판별 불가</b>로 분리했고, 직급·인원 균형·실제 업무량·성과는 반영하지 않았습니다. 기관 간 이동은 제안하지 않습니다. 최종 조직 구성은 사람이 결정합니다.</div></div>'
        + '<div class="card"><h3>인원별 제안 근거 <small>현재 소속·직무와 적합도 1위 직무 비교 · ' + ok.length + '명 배치 / ' + nd + '명 판별 불가</small></h3><div class="n-scroll"><table class="ov-table n-table"><tr><th scope="col">인원</th>' + (multi ? '<th scope="col">기관</th>' : '') + '<th scope="col">현재 소속 · 직무</th><th scope="col">제안 직무</th><th scope="col">적합도</th><th scope="col">비교</th></tr>' + rows + '</table></div></div>';
    }
    return '<div class="n-basispg"><div class="n-page-head"><h2>조직도</h2><p>기관별로 현재 조직 구조와, 유형 검사 결과로 본 적합 직무 기준의 제안 조직을 비교합니다. 개인정보는 이 브라우저 안에서만 처리됩니다.</p></div><div class="card">' + tabs + '</div>' + body + '</div>';
  };
  document.addEventListener('click', e => { const t = e.target.closest && e.target.closest('[data-orgsel]'); if (!t) return; NF.orgSel = t.dataset.orgsel; const h = document.getElementById('ws-org'); if (h) h.innerHTML = NF.orgPage(); });
  document.addEventListener('click', e => { const t = e.target.closest && e.target.closest('[data-orgtab]'); if (!t) return; NF.orgTab = t.dataset.orgtab; const h = document.getElementById('ws-org'); if (h) h.innerHTML = NF.orgPage(); });

  // ---------- 시작: 저장된 편집 복원 ----------
  window.renderProfile && renderProfile(); window.compareReset && compareReset();
  idbGet().then(v => { if (v && v.tasks && v.evidence) { E = Object.assign(fresh(), v); } if (!root.hidden) shell(); });
})();
