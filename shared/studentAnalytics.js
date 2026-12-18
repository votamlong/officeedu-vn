import { APP_COLORS, calculateLevelFromXp } from './constants.js';
import { EXERCISES } from './exercisesData.js';

export function mergeAllExercises(baseExercises = EXERCISES, customExercises = [], deletedIds = []) {
  const deleted = new Set(deletedIds || []);
  const customMap = new Map((customExercises || []).map((e) => [e.id, e]));
  const merged = [];
  for (const ex of baseExercises) {
    if (deleted.has(ex.id)) continue;
    merged.push(customMap.get(ex.id) || ex);
    customMap.delete(ex.id);
  }
  for (const ce of customMap.values()) {
    if (!deleted.has(ce.id)) merged.push(ce);
  }
  return merged;
}

function appShortLabel(app) {
  return APP_COLORS[app]?.short || app;
}

/**
 * Compute quantitative progress, multi-app balance, trend delta, and competition selection tier
 * for all students in OfficeEdu VN (Word / Excel / PowerPoint + Theory + XP + Real Office readiness).
 */
export function computeOfficeStudentAnalytics({
  users = [],
  submissions = [],
  lessonProgress = [],
  exercises = EXERCISES,
  gradeFilter = '',
  classFilter = '',
} = {}) {
  const exMap = new Map((exercises || []).map((e) => [e.id, e]));
  let studentUsers = (users || []).filter((u) => u.role === 'student');

  if (gradeFilter) {
    studentUsers = studentUsers.filter((u) => Number(u.grade) === Number(gradeFilter));
  }
  if (classFilter && String(classFilter).trim()) {
    const q = String(classFilter).trim().toLowerCase();
    studentUsers = studentUsers.filter((u) => String(u.className || u.class_name || '').toLowerCase().includes(q));
  }

  const students = studentUsers.map((st) => {
    const stSubs = (submissions || [])
      .filter((s) => (s.userId ?? s.user_id) === st.id)
      .map((s) => ({
        id: s.id,
        exerciseId: s.exerciseId ?? s.exercise_id,
        app: s.app || exMap.get(s.exerciseId ?? s.exercise_id)?.app || 'word',
        mode: s.mode || 'studio',
        score: Number(s.score || 0),
        passed: Boolean(s.passed),
        createdAt: s.createdAt ?? s.created_at ?? '',
      }))
      .sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));

    const lessonsCount = (lessonProgress || []).filter((l) => (l.userId ?? l.user_id) === st.id).length;

    const appStats = {};
    for (const app of ['word', 'excel', 'powerpoint']) {
      const list = stSubs.filter((s) => s.app === app);
      if (list.length === 0) {
        appStats[app] = { attempts: 0, bestScore: null, latestScore: null, passedCount: 0 };
      } else {
        const bestScore = Math.max(...list.map((x) => x.score));
        const latestScore = list[list.length - 1].score;
        const passedCount = new Set(list.filter((x) => x.passed).map((x) => x.exerciseId)).size;
        appStats[app] = { attempts: list.length, bestScore, latestScore, passedCount };
      }
    }

    const bestWord = appStats.word.bestScore;
    const bestExcel = appStats.excel.bestScore;
    const bestPpt = appStats.powerpoint.bestScore;
    const attemptedScores = [bestWord, bestExcel, bestPpt].filter((v) => v !== null);
    const avgAttemptedScore = attemptedScores.length
      ? Number((attemptedScores.reduce((a, b) => a + b, 0) / attemptedScores.length).toFixed(2))
      : null;

    // Trend calculation: recent half vs earlier half of chronological submissions
    let earlierAvg = null;
    let recentAvg = null;
    let trendDelta = 0;
    let trendLabel = 'Chưa luyện tập';

    if (stSubs.length === 1) {
      recentAvg = Number(stSubs[0].score.toFixed(2));
      trendLabel = 'Mới bắt đầu';
    } else if (stSubs.length >= 2) {
      const mid = Math.floor(stSubs.length / 2);
      const early = stSubs.slice(0, mid);
      const recent = stSubs.slice(mid);
      earlierAvg = Number((early.reduce((a, s) => a + s.score, 0) / early.length).toFixed(2));
      recentAvg = Number((recent.reduce((a, s) => a + s.score, 0) / recent.length).toFixed(2));
      trendDelta = Number((recentAvg - earlierAvg).toFixed(2));

      if (trendDelta >= 1.0) trendLabel = 'Tiến bộ mạnh';
      else if (trendDelta >= 0.3) trendLabel = 'Tiến bộ';
      else if (trendDelta <= -0.5) trendLabel = 'Giảm phong độ';
      else trendLabel = 'Ổn định';
    }

    const uniquePassedIds = new Set(stSubs.filter((s) => s.passed).map((s) => s.exerciseId));
    const uniqueExercisesPassed = uniquePassedIds.size;
    const passedSubmissions = stSubs.filter((s) => s.passed).length;
    const icdlDesktopPassed = stSubs.filter(
      (s) => s.passed && (s.mode === 'icdl-desktop' || s.mode === 'upload')
    ).length;

    const strongApps = ['word', 'excel', 'powerpoint']
      .filter((app) => (appStats[app].bestScore ?? 0) >= 8.0)
      .map(appShortLabel);

    const weakApps = ['word', 'excel', 'powerpoint']
      .filter((app) => appStats[app].bestScore === null || appStats[app].bestScore < 7.5)
      .map(appShortLabel);

    // Advanced level performance check
    const advancedPassed = Array.from(uniquePassedIds).filter(
      (exId) => exMap.get(exId)?.level === 'nang-cao'
    ).length;

    // Composite Selection Score (0 - 100) tailored for IC3 / MOS / ICDL / Tin học trẻ
    const threeAppSum = (bestWord ?? 0) + (bestExcel ?? 0) + (bestPpt ?? 0);
    const masteryPart = (threeAppSum / 30) * 45; // 45 pts: strong across Word + Excel + PowerPoint
    const breadthPart = Math.min(1, uniqueExercisesPassed / 6) * 20; // 20 pts: breadth of passed exercises
    const xp = Number(st.xp || 0);
    const engagementPart = Math.min(1, (xp / 500) * 0.6 + (lessonsCount / 6) * 0.4) * 15; // 15 pts: theory + XP
    const trendPart =
      stSubs.length === 0
        ? 0
        : stSubs.length === 1
        ? recentAvg >= 8
          ? 6
          : 4
        : Math.max(0, Math.min(10, 5 + trendDelta * 2.5)); // 10 pts: positive growth trend
    const realExamPart = icdlDesktopPassed > 0 ? 10 : passedSubmissions > 0 ? 5 : 0; // 10 pts: real file/desktop readiness

    const selectionScore = Math.round(
      Math.max(0, Math.min(100, masteryPart + breadthPart + engagementPart + trendPart + realExamPart))
    );

    let tier = 'CanBoiDuong';
    let tierLabel = 'Cần bồi dưỡng nền';
    if (selectionScore >= 65 && (avgAttemptedScore ?? 0) >= 8.0 && uniqueExercisesPassed >= 2) {
      tier = 'DoiTuyen';
      tierLabel = 'Đề xuất ĐỘI TUYỂN';
    } else if (selectionScore >= 38 || (trendDelta >= 0.4 && passedSubmissions >= 1) || (avgAttemptedScore ?? 0) >= 7.5) {
      tier = 'TiemNang';
      tierLabel = 'Tiềm năng / Dự bị';
    }

    let recommendationHint = '';
    if (stSubs.length === 0) {
      recommendationHint = 'Chưa nộp bài thực hành; nên giao bài cơ bản Word hoặc Excel để khảo sát năng lực.';
    } else if (tier === 'DoiTuyen') {
      recommendationHint = weakApps.length
        ? `Năng lực nổi bật (${strongApps.join(', ')}); cần bổ sung thêm ${weakApps.join(', ')} để tròn điểm 3 môn thi.`
        : `Đồng đều cả 3 ứng dụng (${strongApps.join(', ')}), phù hợp ôn thi nâng cao IC3/MOS/ICDL.`;
    } else if (trendDelta >= 0.4) {
      recommendationHint = `Đang tiến bộ (+${trendDelta}đ); nên giao thêm bài mức Khá/Nâng cao ở ${weakApps[0] || 'Excel'}.`;
    } else {
      recommendationHint = `Cần củng cố ${weakApps.length ? weakApps.join(', ') : 'kỹ năng thao tác'} từ mức Cơ bản.`;
    }

    return {
      id: st.id,
      username: st.username,
      fullName: st.fullName ?? st.full_name,
      grade: st.grade,
      className: st.className ?? st.class_name,
      xp,
      levelInfo: calculateLevelFromXp(xp),
      lessonsCompleted: lessonsCount,
      totalSubmissions: stSubs.length,
      passedSubmissions,
      uniqueExercisesPassed,
      advancedPassed,
      icdlDesktopPassed,
      wordScore: bestWord,
      excelScore: bestExcel,
      pptScore: bestPpt,
      avgScore: avgAttemptedScore,
      appStats,
      earlierAvg,
      recentAvg,
      trendDelta,
      trendLabel,
      strongApps,
      weakApps,
      selectionScore,
      tier,
      tierLabel,
      recommendationHint,
      lastSubmittedAt: stSubs.length ? stSubs[stSubs.length - 1].createdAt : null,
    };
  });

  // Rank descending by selectionScore, then xp, then avgScore
  students.sort(
    (a, b) =>
      b.selectionScore - a.selectionScore ||
      (b.avgScore ?? 0) - (a.avgScore ?? 0) ||
      b.xp - a.xp
  );

  const avgForApp = (app) => {
    const vals = students.map((s) => s.appStats[app]?.bestScore).filter((v) => v !== null);
    return vals.length ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2)) : null;
  };

  return {
    students,
    summary: {
      totalStudents: students.length,
      teamCandidatesCount: students.filter((s) => s.tier === 'DoiTuyen').length,
      reserveCandidatesCount: students.filter((s) => s.tier === 'TiemNang').length,
      mostImprovedCount: students.filter((s) => s.trendDelta >= 0.3).length,
      needSupportCount: students.filter((s) => s.tier === 'CanBoiDuong').length,
      appAverages: {
        word: avgForApp('word'),
        excel: avgForApp('excel'),
        powerpoint: avgForApp('powerpoint'),
      },
    },
  };
}

/**
 * Deterministic instant fallback when Gemini AI is unavailable or API key not provided yet.
 */
export function buildFallbackTeamAnalysis(analytics) {
  const list = analytics?.students || [];
  const official = list.filter((s) => s.tier === 'DoiTuyen').slice(0, 6);
  const reserve = list.filter((s) => s.tier === 'TiemNang').slice(0, 6);
  const improved = [...list]
    .filter((s) => s.trendDelta > 0 || (s.totalSubmissions >= 2 && (s.avgScore ?? 0) >= 7.5))
    .sort((a, b) => b.trendDelta - a.trendDelta || (b.avgScore ?? 0) - (a.avgScore ?? 0))
    .slice(0, 5);
  const support = list.filter((s) => s.tier === 'CanBoiDuong').slice(0, 6);

  const missingApps = new Set();
  for (const s of [...official, ...reserve]) {
    for (const w of s.weakApps || []) missingApps.add(w);
  }
  const focusAppList = missingApps.size ? [...missingApps] : ['Excel', 'PowerPoint'];

  return {
    source: 'local-heuristic',
    summaryOverview:
      list.length === 0
        ? 'Chưa có học sinh nào trong bộ lọc hiện tại.'
        : `Hệ thống đã phân tích ${list.length} học sinh dựa trên điểm tự chấm 2 lớp (Word/Excel/PowerPoint), tiến độ lý thuyết, xu hướng tiến bộ và kỹ năng làm bài thực tế. Hiện có ${official.length} ứng viên nổi bật vào Đội tuyển và ${reserve.length} học sinh tiềm năng.`,
    officialTeam: official.map((s) => ({
      username: s.username,
      fullName: s.fullName,
      reason: `Điểm tuyển chọn ${s.selectionScore}/100, ĐTB ${s.avgScore ?? 0}/10, đã đạt ${s.uniqueExercisesPassed} bài thực hành (${s.xp} XP).`,
      strengths: s.strongApps.length ? s.strongApps.join(', ') : 'Nền tảng ổn định',
      focusAreas: s.weakApps.length ? `Cần luyện thêm ${s.weakApps.join(', ')} ở mức Nâng cao` : 'Ôn luyện đề tổng hợp IC3/MOS bấm giờ',
    })),
    reserveTeam: reserve.map((s) => ({
      username: s.username,
      fullName: s.fullName,
      reason: `Điểm tuyển chọn ${s.selectionScore}/100 (${s.trendLabel}).`,
      potential: s.recommendationHint,
    })),
    mostImproved: improved.map((s) => ({
      username: s.username,
      fullName: s.fullName,
      progressNote:
        s.trendDelta > 0
          ? `Tăng +${s.trendDelta} điểm ở các lần nộp gần nhất (gần đây đạt TB ${s.recentAvg}/10).`
          : `Duy trì phong độ tốt với ${s.totalSubmissions} lượt nộp bài (TB ${s.avgScore ?? 0}/10).`,
    })),
    needSupport: support.map((s) => ({
      username: s.username,
      fullName: s.fullName,
      weakTopics: s.weakApps.length ? s.weakApps.join(', ') : 'Chưa làm đủ bài',
      recommendedAction: s.recommendationHint,
    })),
    recommendedExercisesToAssign: focusAppList.slice(0, 3).map((appName) => ({
      app: appName === 'Word' ? 'word' : appName === 'PowerPoint' ? 'powerpoint' : 'excel',
      level: official.length > 0 ? 'nang-cao' : 'kha',
      topic:
        appName === 'Word'
          ? 'Thể thức văn bản NĐ 30/2020, Bảng biểu & Header/Footer'
          : appName === 'PowerPoint'
          ? 'Thiết kế 5 Slide + Theme + Transition + Animation chuẩn ICDL'
          : 'Công thức SUM, AVERAGE, IF, COUNTIF khóa vùng $ & Biểu đồ',
      why: `Nhiều học sinh cần tăng điểm hoặc hoàn thiện kỹ năng ${appName} để đạt chuẩn dự thi IC3/MOS/ICDL.`,
    })),
  };
}
