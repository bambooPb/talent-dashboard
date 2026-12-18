// ===== 데이터 업로드 (CSV / JSON) =====
// 파일은 브라우저 안에서만 읽습니다. 서버·외부로 전송하지 않습니다.
(function () {
  const DEMO = JSON.parse(JSON.stringify(PEOPLE)); // 데모로 되돌리기용
  const KEY = 'talent-dashboard-data'; // sessionStorage: 탭을 닫으면 사라짐
  const N9 = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const HEAD = ['ID', ...(window.NCS_MODE ? ['기관'] : []), '이름', '직급', '본부', '팀', '직무', '재직기간', '이메일', '사진',
    // 입력 순서: 애니어그램 → MBTI → DISC → 강점혁명 → 다중지능
    '애니어그램_결합문자', '애니어그램_주유형', '애니어그램_설문차수', '애니어그램_검사일',
    'MBTI', 'MBTI_EI', 'MBTI_SN', 'MBTI_TF', 'MBTI_JP', 'MBTI_검사일',
    'DISC_D', 'DISC_I', 'DISC_S', 'DISC_C', 'DISC_검사일',
    '강점_1', '강점_2', '강점_3', '강점_4', '강점_5', '강점_검사일',
    ...MI_AXES.map((_, i) => '다중지능_' + (i + 1) + '순위'), '다중지능_검사일'];

  // ---------- CSV ----------
  function parseCSV(text) {
    text = text.replace(/^﻿/, '');
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true;
      else if (c === ',') { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += c;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(r => r.some(x => x.trim() !== ''));
  }
  const csvCell = v => { v = v == null ? '' : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const toCSV = rows => '﻿' + rows.map(r => r.map(csvCell).join(',')).join('\r\n');

  function decode(buf) { // UTF-8 우선, 실패 시 엑셀 한글 CSV(CP949)로 해석
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); }
    catch (e) { return new TextDecoder('euc-kr').decode(buf); }
  }

  // ---------- 행 → 인물 ----------
  function rowToPerson(o, idx, errs, warns, notes) {
    const at = m => `${idx + 2}행(${o['이름'] || '이름 없음'}): ${m}`;
    const name = (o['이름'] || '').trim();
    if (!name) { errs.push(`${idx + 2}행: 이름이 비어 있어 건너뜀`); return null; }
    const num = (k, lo, hi) => { const s = (o[k] ?? '').toString().trim(); if (s === '') return null; const v = Number(s);
      if (!isFinite(v) || v < lo || v > hi) { warns.push(at(`${k} 값 '${s}' 은(는) ${lo}~${hi} 범위의 숫자여야 해서 무시`)); return null; } return v; };
    const p = { id: (o['ID'] || '').trim() || 'u' + String(idx + 1).padStart(3, '0'), name,
      org: (o['기관'] || '').trim(), grade: o['직급'] || '', dept: o['본부'] || '', team: o['팀'] || '', role: o['직무'] || '', tenure: o['재직기간'] || '', email: o['이메일'] || '', photo: '',
      tags: [], assessments: {}, jobFit: {} };

    const ph = (o['사진'] || '').trim();
    if (ph) { if (/^s*(javascript|vbscript|https?):/i.test(ph)) warns.push(at('사진은 PC 안의 상대 경로(예: photos/홍길동.jpg)만 사용할 수 있어 무시(외부 주소 차단)')); else p.photo = ph; }
    const type = (o['MBTI'] || '').trim().toUpperCase();
    if (type) {
      if (!/^[EI][SN][TF][JP]$/.test(type)) warns.push(at(`MBTI '${type}' 형식 오류(예: ENTJ)로 무시`));
      else { const d = [['EI', 'E'], ['SN', 'S'], ['TF', 'T'], ['JP', 'J']], axes = {};
        d.forEach(([k, l], i) => { const v = num('MBTI_' + k, 0, 100); axes[k] = v ?? (type[i] === l ? 70 : 30); });
        const assumed = d.some(([k]) => String(o['MBTI_' + k] ?? '').trim() === '');
        p.assessments.mbti = { type, axes, assumed, date: o['MBTI_검사일'] || '-' }; }
    }
    const combo = (o['애니어그램_결합문자'] || '').trim().toUpperCase();
    let main = num('애니어그램_주유형', 1, 9);
    const fromCombo = ENNEA_COMBO[combo];
    if (combo && !fromCombo) warns.push(at(`애니어그램 결합문자 '${combo}' 은(는) AX~CZ 중 하나여야 해서 무시`));
    if (main && fromCombo && main !== fromCombo) warns.push(at(`결합문자 ${combo}(=${fromCombo}번)와 주유형 ${main}번이 달라 주유형을 사용`));
    main = main || fromCombo;
    if (main) { const e = { main, combo: ENNEA_INFO[main].combo, round: num('애니어그램_설문차수', 1, 2), date: o['애니어그램_검사일'] || '-' };
      const wg = num('애니어그램_날개', 1, 9); if (wg) e.wing = wg;
      const sc = N9.map(i => num('애니어그램_' + i, 0, 100)); if (sc.some(v => v != null)) e.scores = sc.map(v => v ?? 0);
      p.assessments.enneagram = e; }
    const norm = s => String(s || '').replace(/[\s·.\-_/]/g, '');
    const rk = MI_AXES.map((_, i) => (o['다중지능_' + (i + 1) + '순위'] || '').trim());
    if (rk.some(Boolean)) {
      const mapped = rk.map(x => canonMi(x));
      rk.forEach((x, i) => { if (mapped[i] && squash(x) !== mapped[i]) notes.push(`다중지능 '${squash(x)}' → '${mapped[i]}'`); });
      const bad = rk.map((x, i) => x && !mapped[i] ? `${i + 1}순위 '${x}'` : null).filter(Boolean);
      if (bad.length) warns.push(at(`다중지능 영역 이름 오류(${bad.join(', ')}) — 사용 가능: ${MI_AXES.join('/')}`));
      else if (mapped.some(x => !x)) warns.push(at('다중지능은 1~8순위를 모두 입력해야 해서 무시'));
      else if (new Set(mapped).size !== MI_AXES.length) warns.push(at('다중지능 순위에 같은 영역이 중복되어 무시'));
      else p.assessments.mi = { ranks: mapped, date: o['다중지능_검사일'] || '-' };
    }
    const dv = ['D', 'I', 'S', 'C'].map(k => num('DISC_' + k, 0, 100));
    if (dv.some(v => v != null)) { if (dv.some(v => v == null)) warns.push(at('DISC 일부 유형이 비어 0으로 처리'));
      p.assessments.disc = { scores: { D: dv[0] ?? 0, I: dv[1] ?? 0, S: dv[2] ?? 0, C: dv[3] ?? 0 }, date: o['DISC_검사일'] || '-' }; }
    const rawTop = [1, 2, 3, 4, 5].map(i => (o['강점_' + i] || '').trim()).filter(Boolean);
    if (rawTop.length) {
      const top = [];
      rawTop.forEach(t => { const c = canonStrength(t);
        if (!c) { warns.push(at(`강점 '${t}' 은(는) 34개 강점 목록에 없어 제외`)); return; }
        if (squash(t) !== c) notes.push(`강점 '${t}' → '${c}'`);
        if (!top.includes(c)) top.push(c); });
      if (top.length) p.assessments.strengths = { top, date: o['강점_검사일'] || '-' };
    }
    Object.keys(o).filter(k => k.startsWith('적합_') && String(o[k]).trim() !== '').forEach(k => {
      const v = Number(o[k]); if (!isFinite(v) || v < 0 || v > 100) warns.push(at(`${k} 값 '${o[k]}' 무시(0~100)`)); else p.jobFit[k.slice(3)] = v; });
    return p;
  }

  function parseFile(name, buf) {
    const errs = [], warns = [], notes = []; let people = [];
    const text = decode(buf);
    if (/\.json$/i.test(name)) {
      let j; try { j = JSON.parse(text); } catch (e) { return { errs: ['JSON 형식 오류: ' + e.message], warns, notes, people }; }
      const arr = Array.isArray(j) ? j : j.PEOPLE || j.people;
      if (!Array.isArray(arr)) return { errs: ['JSON 최상위는 인물 배열이어야 합니다.'], warns, notes, people };
      arr.forEach((p, i) => { if (p && p.assessments?.mi?.scores && !p.assessments.mi.ranks) p.assessments.mi = { ranks: miFromScores(p.assessments.mi.scores), date: p.assessments.mi.date || '-' }; return p && p.name ? people.push({ tags: [], jobFit: {}, assessments: {}, id: 'u' + (i + 1), ...p }) : errs.push(`${i + 1}번째 항목: name 없음`); });
    } else {
      const rows = parseCSV(text).map(r => r.map(c => c.replace(/\s+/g, ' ').trim()));
      if (rows.length < 2) return { errs: ['데이터 행이 없습니다. 템플릿을 내려받아 형식을 확인하세요.'], warns, notes, people };
      const head = rows[0].map(h => h.trim());
      if (!head.includes('이름')) return { errs: ["첫 줄에 '이름' 열이 필요합니다."], warns, notes, people };
      const seen = new Set();
      rows.slice(1).forEach((r, i) => { const o = {}; head.forEach((h, k) => o[h] = (r[k] ?? '').trim());
        const p = rowToPerson(o, i, errs, warns, notes); if (!p) return;
        if (seen.has(p.id)) { warns.push(`${i + 2}행(${p.name}): ID '${p.id}' 중복 → 새 ID 부여`); p.id += '_' + (i + 1); }
        seen.add(p.id); people.push(p); });
    }
    return { errs, warns, notes, people };
  }

  // ---------- 인물 → 행 (템플릿·내보내기) ----------
  function exportRows(list) {
    const jobs = [...new Set(list.flatMap(p => Object.keys(p.jobFit || {})))];
    const rows = [[...HEAD, ...jobs.map(j => '적합_' + j)]];
    list.forEach(p => { const a = p.assessments, m = a.mbti, e = a.enneagram, mi = a.mi, s = a.strengths;
      rows.push([p.id, ...(window.NCS_MODE ? [p.org || ''] : []), p.name, p.grade, p.dept, p.team, p.role, p.tenure, p.email || '', p.photo || '',
        e?.combo, e?.main, e?.round, e?.date,
        m?.type, m?.axes.EI, m?.axes.SN, m?.axes.TF, m?.axes.JP, m?.date,
        a.disc?.scores.D, a.disc?.scores.I, a.disc?.scores.S, a.disc?.scores.C, a.disc?.date,
        ...[0, 1, 2, 3, 4].map(i => s?.top[i]), s?.date,
        ...MI_AXES.map((_, i) => mi?.ranks[i]), mi?.date,
        ...jobs.map(j => p.jobFit?.[j])]); });
    return rows;
  }
  function download(name, text, type) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); URL.revokeObjectURL(a.href);
  }

  // ---------- 적용 ----------
  function setData(list, real) {
    PEOPLE.splice(0, PEOPLE.length, ...list);
    document.body.classList.toggle('real', real);
    current = PEOPLE[0].id; subTab = 'overall'; renderProfile(); window.compareReset();
    document.getElementById('dataStatus').textContent = real ? `업로드 데이터 ${PEOPLE.length}명` : '데모 데이터';
  }
  function persist(real) { if (window.NCS_MODE) return; try { real ? sessionStorage.setItem(KEY, JSON.stringify(PEOPLE)) : sessionStorage.removeItem(KEY); } catch (e) { } }

  // ---------- UI ----------
  const modal = document.getElementById('uploadModal'), body = document.getElementById('upBody');
  let parsed = null;
  const list = (arr, cls) => arr.length ? `<ul class="${cls}">${arr.slice(0, 30).map(x => `<li>${esc(x)}</li>`).join('')}${arr.length > 30 ? `<li>… 외 ${arr.length - 30}건</li>` : ''}</ul>` : '';

  function noteBlock(notes) {
    if (!notes || !notes.length) return '';
    const cnt = {}; notes.forEach(n => cnt[n] = (cnt[n] || 0) + 1);
    const items = Object.entries(cnt).map(([k, v]) => k + (v > 1 ? ' ×' + v : ''));
    return `<details class="up-help"><summary>표기 자동 변환 ${notes.length}건 (대표 표기로 맞춤)</summary>${list(items, 'infos')}</details>`;
  }
  function showResult(res, fname) {
    parsed = res;
    const ok = res.people.length > 0;
    body.querySelector('#upResult').innerHTML = `<div class="up-sum ${ok ? 'ok' : 'bad'}"><b>${esc(fname)}</b> — 인원 ${res.people.length}명 인식 · 오류 ${res.errs.length} · 경고 ${res.warns.length}</div>
      ${list(res.errs, 'errs')}${list(res.warns, 'warns')}${noteBlock(res.notes)}
      ${ok ? `<div class="up-act"><label><input type="radio" name="upMode" value="replace" checked> 기존 데이터를 교체</label>
        <label><input type="radio" name="upMode" value="merge"> 기존에 추가 (같은 ID는 덮어쓰기)</label>
        <button class="btn primary" id="upApply">적용</button></div>` : ''}`;
    const ap = body.querySelector('#upApply');
    if (ap) ap.onclick = () => {
      const mode = body.querySelector('input[name=upMode]:checked').value;
      let next = res.people;
      if (mode === 'merge') { const m = new Map(PEOPLE.map(p => [p.id, p])); res.people.forEach(p => m.set(p.id, p)); next = [...m.values()]; }
      setData(next, true); persist(true); modal.hidden = true;
    };
  }
  async function handleFile(f) {
    if (!f) return;
    showResult(parseFile(f.name, await f.arrayBuffer()), f.name);
  }

  body.innerHTML = `
    <p class="note">CSV(엑셀에서 '다른 이름으로 저장 → CSV') 또는 JSON 파일을 올릴 수 있습니다. 파일은 이 브라우저 안에서만 처리되며 외부로 전송되지 않습니다.</p>
    <div class="up-btns"><button class="btn" id="upTpl">템플릿 내려받기 (CSV)</button><button class="btn" id="upExp">현재 데이터 내보내기 (CSV)</button><button class="btn" id="upDemo">데모 데이터로 되돌리기</button></div>
    <label class="drop" id="drop"><input type="file" id="upFile" accept=".csv,.json" hidden><b>파일을 끌어다 놓거나 클릭해서 선택</b><small>.csv · .json</small></label>
    <div id="upResult"></div>
    <details class="up-help"><summary>열 구성 안내</summary><div class="note">
      필수: <b>이름</b>.${window.NCS_MODE ? ' 기관(선택): <b>기관</b> 열에 기관명을 넣으면 조직도가 기관별로 나뉩니다(여러 기관을 한 파일에 담을 수 있음, 비우면 “기관 미지정”).' : ''} 사진: <b>사진</b> 열에 이미지 경로(예: photos/홍길동.jpg, index.html 기준 상대 경로 — 외부 주소는 차단). 비우면 기본 캐릭터 이미지가 표시됩니다.<br>
      기타: 나머지는 비워도 됩니다(해당 검사 탭은 '데이터 없음'으로 표시).<br>
      <span class="note">입력 순서: 애니어그램 → MBTI → DISC → 강점혁명 → 다중지능</span><br>
      애니어그램: <b>애니어그램_결합문자</b>(AX~CZ) 또는 <b>애니어그램_주유형</b>(1~9) 중 하나, <b>애니어그램_설문차수</b>(1 또는 2). 날개·1~9번 점수 열(애니어그램_날개, 애니어그램_1~9)은 선택.<br>
      MBTI: <b>MBTI</b>(예 ENTJ) + 선택 <b>MBTI_EI/SN/TF/JP</b>(E·S·T·J 쪽 %, 비우면 70/30 자동).<br>
      DISC: <b>DISC_D</b>, <b>DISC_I</b>, <b>DISC_S</b>, <b>DISC_C</b> (0~100).<br>
      강점혁명: <b>강점_1</b>~<b>강점_5</b> (34개 강점 이름. 관계자·맥락·경쟁·신중함 등 별칭은 절친·회고·승부·심사숙고로 자동 변환).<br>
      다중지능: <b>다중지능_1순위</b>~<b>다중지능_8순위</b> 칸에 영역 이름을 1순위부터 입력 (언어, 논리수학, 공간, 신체운동, 음악, 인간친화, 자기성찰, 자연친화 — 8개 모두, 중복 없이. 대인관계·공간지능 등 별칭과 줄바꿈·공백은 자동 처리).<br>
      직무 적합도: <b>적합_직무명</b> 형식의 열을 자유롭게 추가(0~100). 예) 적합_경영기획</div></details>`;
  const q = s => body.querySelector(s);
  q('#upTpl').onclick = () => download('인재프로파일_템플릿.csv', toCSV(exportRows(DEMO.slice(0, 2).map(p => ({ ...p, name: '(예시) ' + p.name, email: '', id: 'sample_' + p.id })))), 'text/csv');
  q('#upExp').onclick = () => download('인재프로파일_현재데이터.csv', toCSV(exportRows(PEOPLE)), 'text/csv');
  q('#upDemo').onclick = () => { setData(JSON.parse(JSON.stringify(DEMO)), false); persist(false); showResult({ errs: [], warns: [], people: [] }, '데모 데이터 복원'); q('#upResult').innerHTML = '<div class="up-sum ok">데모 데이터로 되돌렸습니다.</div>'; };
  q('#upFile').onchange = e => handleFile(e.target.files[0]);
  const drop = q('#drop');
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => handleFile(e.dataTransfer.files[0]));
  drop.addEventListener('click', e => { if (e.target.tagName !== 'INPUT') q('#upFile').click(); e.preventDefault(); });

  document.getElementById('openUpload').onclick = () => { modal.hidden = false; };
  document.getElementById('upClose').onclick = () => { modal.hidden = true; };
  modal.addEventListener('click', e => { if (e.target === modal) modal.hidden = true; });

  // 같은 탭에서 새로고침 시 직전 업로드 데이터 복원
  if (!window.NCS_MODE) try { const s = sessionStorage.getItem(KEY); if (s) { const arr = JSON.parse(s); if (arr.length) setData(arr, true); } } catch (e) { }
})();
