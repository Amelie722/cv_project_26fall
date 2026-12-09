// 설계 원리(DP1~DP7) ↔ 화면 요소 대응표. 교사 설정 '설계 원리 표시'를 켜면 화면 요소 옆에 DP 꼬리표가 붙는다.
// 같은 표를 README와 설계 문서에서 쓴다. 원리 이름과 화면 적용 기준은 웹 설계 계획서 2절을 따른다.
export const DP = {
  DP1: '신체-개념 통합: 몸 동작 1개 = 화면의 ML 대상 1개(점·선·중심·값)',
  DP2: '데이터·특징 가시화: 특징 공간 그래프와 특징 수치 패널을 항상 표시',
  DP3: '과정의 선택적 가시화: 활동마다 드러낼 과정 1~2개만 단계별로, 나머지는 결과만',
  DP4: '조작·데이터 생성: 코드 없이 촬영 버튼·슬라이더·동작으로만 조작',
  DP5: '판단 비교: 학생이 확정한 뒤에만 기계 결과 공개, 나란히 비교',
  DP6: '즉각·과정 피드백: 조작 직후 화면 갱신, 결과 옆에 이유',
  DP7: '단계적 공개·성찰: 5단계 진행 막대, 단계마다 질문',
};

// [선택자, 원리, 이 화면에서 하는 일]
export const DP_MAP = [
  ['#kHand', 'DP1 DP4 DP6', '펼친 손가락 수 = k. 손 골격과 계산에 쓰는 점을 그래프 위에 표시, 0.7초 유지 고리가 차면 바뀜'],
  ['#armBtn', 'DP1 DP4 DP6', '팔뚝 방향 = 직선 기울기, 손목 높이 = 직선 위치. 오차가 바로 갱신, 1.5초 멈추면 고정(확정은 버튼)'],
  ['#phases', 'DP7 DP5', '①~⑤ 단계 막대. ③ 확정 전에는 ④에 자물쇠'],
  ['#feat', 'DP2 DP3', '랜드마크 → 특징 숫자(계산식은 툴팁). 계산에 쓰는 특징만 진하게'],
  ['.center', 'DP1 DP2 DP3', '웹캠 영상 위 특징 공간 그래프. 계산에 쓰는 랜드마크만 노란 점, 지금 내 자세가 큰 원'],
  ['.poses', 'DP1 DP4', '상황 카드: 누가 왜 쓰는 AI인지, 어떤 동작을 할지'],
  ['#shoot', 'DP4 DP1', '3초 뒤 촬영 → 점이 바로 찍힘'],
  ['.bar', 'DP6', '반별 모은 개수 / 목표'],
  ['.roles', 'DP4', '모둠 역할 나누기'],
  ['.seg', 'DP4', '학습·시험 데이터, 보기 전환'],
  ['#panel input[type=range]', 'DP4', '슬라이더로 매개변수 바꾸기(k, 기준값, 보폭 등)'],
  ['.count', 'DP1 DP6', '손·마우스로 고른 개수'],
  ['#confirm', 'DP5', '내 판단 확정. 누르기 전에는 기계 결과 숨김'],
  ['.flow', 'DP3', '알고리즘 절차를 단계 칩으로'],
  ['#step, #s1, #all, #end', 'DP3', '기계 절차를 한 단계씩 / 끝까지'],
  ['.vs', 'DP5 DP6', '내 결과 vs 기계 결과'],
  ['.why', 'DP6', '결과의 이유 1줄'],
  ['.acc', 'DP6', '정확도·오차·흩어짐 숫자'],
  ['table.mx', 'DP6 DP2', '혼동표·조건별 정확도·비교표'],
  ['.ask', 'DP7', '미리 생각하기 / 다음 행동 질문'],
  ['.q', 'DP7', '⑤ 성찰 질문'],
];

// 그래프 안(캔버스)에 그려져 꼬리표를 붙일 수 없는 요소
export const DP_CANVAS = [
  ['노란 점', 'DP3', '계산에 쓰는 랜드마크만 강조'],
  ['큰 원 · 지금 내 …', 'DP1 DP6', '지금 자세가 특징 공간의 어디인지 실시간 표시'],
  ['● 학습 ○ 시험', 'DP2', '학습·시험 데이터 구분'],
  ['색칠된 영역', 'DP2 DP6', '결정 영역 / 군집 영역'],
  ['✕', 'DP6', '틀린 시험 점'],
  ['회색 점선 · 회색 ○', 'DP5', '내가 확정한 직선·중심을 기계 결과와 겹쳐 표시'],
];

export function tagDP(on) {
  document.querySelectorAll('.dpb').forEach(e => e.remove());
  document.querySelectorAll('.dpon').forEach(e => e.classList.remove('dpon'));
  document.body.classList.toggle('dpmode', !!on);
  if (!on) return;
  for (const [sel, dps, what] of DP_MAP) {
    const el = document.querySelector(sel); if (!el) continue;
    const b = document.createElement('span');
    b.className = 'dpb'; b.textContent = dps;
    b.title = `${what}\n\n` + dps.split(' ').map(d => `${d} ${DP[d]}`).join('\n');
    // 버튼·입력·표는 앞에, 상자는 안쪽 맨 앞에 붙인다(격자 배치를 깨지 않게)
    if (/^(BUTTON|INPUT|TABLE|SELECT)$/.test(el.tagName)) el.before(b); else el.prepend(b);
    el.classList.add('dpon');
  }
  const c = document.querySelector('.center');
  if (c && !c.querySelector('.dpcanvas')) {
    const d = document.createElement('div'); d.className = 'dpcanvas dpb';
    d.innerHTML = DP_CANVAS.map(([k, dps, w]) => `<span title="${w}"><b>${dps}</b> ${k}</span>`).join('');
    c.append(d);
  }
}
