// ============================================================
// 인재 프로파일링 데이터 (가상 데이터 · DEMO)
// 실제 데이터로 교체할 때는 이 파일의 PEOPLE 배열만 수정하면 됩니다.
// 애니어그램: main(1~9) 또는 combo(결합문자 AX~CZ), round(설문 차수 1|2). wing·scores 는 선택
// 다중지능: ranks = 1순위~8순위 영역 이름 (MI_AXES 8개를 중복 없이)
// DISC: scores 는 D/I/S/C 각 0~100
// 새 검사를 추가하려면: ① person.assessments 에 키 추가 ② app.js 의 ASSESSMENTS 에 렌더러 등록
// 직무 맞춤 등급은 person.jobFit 에 { 직무명: 점수(0~100) } 형태로 추후 입력
// ============================================================

// 다중지능 영역 (표기: 인간친화). 업로드 시 별칭(대인관계 등)도 인식
const MI_AXES = ['언어', '논리수학', '공간', '신체운동', '음악', '인간친화', '자기성찰', '자연친화'];

// 강점혁명(CliftonStrengths 34) 영역 구분
const STRENGTH_DOMAIN = {
  // 실행력
  '성취': '실행력', '정리': '실행력', '신념': '실행력', '공정성': '실행력', '심사숙고': '실행력', '체계': '실행력', '집중': '실행력', '책임': '실행력', '복구': '실행력',
  // 영향력
  '행동': '영향력', '지휘': '영향력', '커뮤니케이션': '영향력', '승부': '영향력', '최상화': '영향력', '자기확신': '영향력', '중요성': '영향력', '사교성': '영향력',
  // 관계구축
  '적응': '관계구축', '연결성': '관계구축', '개발': '관계구축', '공감': '관계구축', '화합': '관계구축', '포용': '관계구축', '개별화': '관계구축', '긍정': '관계구축', '절친': '관계구축',
  // 전략적 사고
  '분석': '전략적 사고', '회고': '전략적 사고', '미래지향': '전략적 사고', '발상': '전략적 사고', '수집': '전략적 사고', '지적사고': '전략적 사고', '배움': '전략적 사고', '전략': '전략적 사고'
};
// 별칭 → 대표 표기 (업로드 시 자동 변환). 공백은 제거하고 비교
const STRENGTH_ALIAS = {
  '관계자': '절친', '맥락': '회고', '경쟁': '승부', '신중함': '심사숙고', '규율': '체계', '학습자': '배움', '의사소통': '커뮤니케이션',
  '존재감': '중요성', '주도력': '지휘', '체계화': '정리', '사교': '사교성', '발견': '발상'
};
const MI_ALIAS = { '대인관계': '인간친화', '대인친화': '인간친화', '논리': '논리수학', '수학': '논리수학', '신체': '신체운동', '운동': '신체운동', '자연': '자연친화', '성찰': '자기성찰' };
const squash = s => String(s == null ? '' : s).replace(/[\s·.\-_/]/g, '');
function canonStrength(t) { const k = squash(t); const c = STRENGTH_ALIAS[k] || k; return STRENGTH_DOMAIN[c] ? c : null; }
function canonMi(t) { let k = squash(t).replace(/지능$/, ''); k = MI_ALIAS[k] || k; return MI_AXES.includes(k) ? k : null; }

const PEOPLE = [
  {
    id: 'p01', name: '김해밀', grade: 'PG4', dept: '경영기획본부', team: '전략기획팀', role: '경영기획', tenure: '3년 4개월',
    email: 'hkim@hemily.example',
    tags: ['평가 있음', '역량 있음'],
    assessments: {
      mbti: { type: 'ENTJ', axes: { EI: 68, SN: 35, TF: 72, JP: 78 }, date: '2025-09-12' },
      enneagram: { main: 3, combo: 'AZ', round: 1, date: '2025-09-12' },
      mi: { ranks: ['논리수학', '자기성찰', '언어', '인간친화', '공간', '자연친화', '음악', '신체운동'], date: '2025-09-20' },
      disc: { scores: { D: 80, I: 55, S: 35, C: 70 }, date: '2025-09-25' },
      strengths: { top: ['전략', '성취', '분석', '미래지향', '지휘'], date: '2025-10-02' }
    },
    jobFit: { '경영기획': 92, '전략기획': 89, '프로젝트 PM': 82, '신사업개발': 78 }
  },
  {
    id: 'p02', name: '이도윤', grade: 'PG3', dept: '인사총무본부', team: '인재개발팀', role: '인재개발', tenure: '5년 1개월',
    email: 'dlee@hemily.example',
    tags: ['평가 있음', '역량 있음'],
    assessments: {
      mbti: { type: 'ENFJ', axes: { EI: 72, SN: 40, TF: 38, JP: 70 }, date: '2025-09-12' },
      enneagram: { main: 2, combo: 'CX', round: 1, date: '2025-09-12' },
      mi: { ranks: ['인간친화', '언어', '자기성찰', '논리수학', '음악', '자연친화', '공간', '신체운동'], date: '2025-09-20' },
      disc: { scores: { D: 50, I: 78, S: 72, C: 40 }, date: '2025-09-25' },
      strengths: { top: ['개발', '공감', '커뮤니케이션', '화합', '긍정'], date: '2025-10-02' }
    },
    jobFit: { '인재개발': 94, 'HRBP': 86, '조직문화': 88, '교육기획': 90 }
  },
  {
    id: 'p03', name: '박서준', grade: 'PG3', dept: 'IT본부', team: '데이터팀', role: '데이터 분석', tenure: '2년 8개월',
    email: 'spark@hemily.example',
    tags: ['평가 있음', '역량 있음'],
    assessments: {
      mbti: { type: 'INTP', axes: { EI: 28, SN: 30, TF: 66, JP: 34 }, date: '2025-09-14' },
      enneagram: { main: 5, combo: 'BZ', round: 2, date: '2025-09-14' },
      mi: { ranks: ['논리수학', '공간', '자기성찰', '언어', '자연친화', '음악', '신체운동', '인간친화'], date: '2025-09-22' },
      disc: { scores: { D: 45, I: 30, S: 48, C: 90 }, date: '2025-09-25' },
      strengths: { top: ['분석', '지적사고', '배움', '체계', '수집'], date: '2025-10-05' }
    },
    jobFit: { '데이터 분석': 95, '경영기획': 74, '프로젝트 PM': 62, '신사업개발': 70 }
  },
  {
    id: 'p04', name: '최하린', grade: 'PG2', dept: '마케팅본부', team: '브랜드팀', role: '브랜드 마케팅', tenure: '1년 9개월',
    email: 'hchoi@hemily.example',
    tags: ['평가 있음', '자기이해 없음'],
    assessments: {
      mbti: { type: 'ENFP', axes: { EI: 80, SN: 22, TF: 42, JP: 30 }, date: '2025-09-15' },
      enneagram: { main: 7, combo: 'AX', round: 1, date: '2025-09-15' },
      mi: { ranks: ['언어', '공간', '인간친화', '음악', '자연친화', '자기성찰', '신체운동', '논리수학'], date: '2025-09-22' },
      disc: { scores: { D: 52, I: 92, S: 55, C: 28 }, date: '2025-09-25' },
      strengths: { top: ['발상', '긍정', '최상화', '커뮤니케이션', '적응'], date: '2025-10-05' }
    },
    jobFit: { '브랜드 마케팅': 91, '콘텐츠 기획': 93, '프로젝트 PM': 68, '영업': 72 }
  },
  {
    id: 'p05', name: '정민재', grade: 'PG4', dept: '운영본부', team: '품질관리팀', role: '품질관리', tenure: '7년 2개월',
    email: 'mjung@hemily.example',
    tags: ['평가 있음', '역량 있음'],
    assessments: {
      mbti: { type: 'ISTJ', axes: { EI: 30, SN: 72, TF: 68, JP: 82 }, date: '2025-09-16' },
      enneagram: { main: 1, combo: 'CZ', round: 2, date: '2025-09-16' },
      mi: { ranks: ['논리수학', '자기성찰', '신체운동', '공간', '자연친화', '언어', '인간친화', '음악'], date: '2025-09-23' },
      disc: { scores: { D: 40, I: 25, S: 66, C: 88 }, date: '2025-09-25' },
      strengths: { top: ['책임', '체계', '심사숙고', '공정성', '집중'], date: '2025-10-06' }
    },
    jobFit: { '품질관리': 96, '운영관리': 90, '감사·컴플라이언스': 87, '경영기획': 70 }
  },
  {
    id: 'p06', name: '한지우', grade: 'PG3', dept: '영업본부', team: '영업기획팀', role: '영업기획', tenure: '4년 0개월',
    email: 'jhan@hemily.example',
    tags: ['평가 있음', '역량 있음'],
    assessments: {
      mbti: { type: 'ESTP', axes: { EI: 76, SN: 64, TF: 60, JP: 36 }, date: '2025-09-16' },
      enneagram: { main: 8, combo: 'AY', round: 1, date: '2025-09-16' },
      mi: { ranks: ['인간친화', '신체운동', '언어', '논리수학', '자연친화', '공간', '자기성찰', '음악'], date: '2025-09-23' },
      disc: { scores: { D: 90, I: 74, S: 30, C: 38 }, date: '2025-09-25' },
      strengths: { top: ['행동', '승부', '지휘', '자기확신', '중요성'], date: '2025-10-06' }
    },
    jobFit: { '영업기획': 90, '영업': 94, '신사업개발': 80, '프로젝트 PM': 77 }
  }
];
