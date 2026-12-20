"use client";

import { useMemo, useState } from "react";

const questions = [
  { category: "SCIENCE", question: "Which planet has the shortest day in our solar system?", answers: ["Mars", "Jupiter", "Mercury", "Saturn"], correct: 1, note: "Jupiter completes one rotation in roughly 9 hours and 56 minutes." },
  { category: "GEOGRAPHY", question: "Which river flows through the greatest number of countries?", answers: ["Danube", "Nile", "Rhine", "Amazon"], correct: 0, note: "The Danube flows through or along the borders of 10 countries." },
  { category: "HISTORY", question: "The ancient city of Petra was primarily built by which civilisation?", answers: ["Phoenicians", "Nabataeans", "Minoans", "Hittites"], correct: 1, note: "Petra was the capital of the Nabataean Kingdom." },
  { category: "MATHEMATICS", question: "What is the sum of the interior angles of a hexagon?", answers: ["540°", "600°", "720°", "900°"], correct: 2, note: "For an n-sided polygon, the sum is (n − 2) × 180°." },
  { category: "SPORT", question: "Which country won the first men's FIFA World Cup in 1930?", answers: ["Brazil", "Italy", "Argentina", "Uruguay"], correct: 3, note: "Uruguay hosted and won the inaugural tournament." }
];

const rankings = [
  { flag: "🇫🇮", country: "Finland", score: "8,420", change: "+4.2%" },
  { flag: "🇯🇵", country: "Japan", score: "8,105", change: "+3.8%" },
  { flag: "🇨🇦", country: "Canada", score: "7,980", change: "+2.9%" },
  { flag: "🇮🇳", country: "India", score: "7,840", change: "+6.1%" },
  { flag: "🇩🇪", country: "Germany", score: "7,720", change: "+1.7%" }
];

export default function Home() {
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const question = questions[questionIndex];
  const progress = useMemo(() => ((questionIndex + (selected !== null ? 1 : 0)) / questions.length) * 100, [questionIndex, selected]);

  function choose(index: number) {
    if (selected !== null || finished) return;
    setSelected(index);
    if (index === question.correct) setScore((value) => value + 1);
  }

  function next() {
    if (questionIndex === questions.length - 1) {
      setFinished(true);
      return;
    }
    setQuestionIndex((value) => value + 1);
    setSelected(null);
  }

  function restart() {
    setQuestionIndex(0);
    setSelected(null);
    setScore(0);
    setFinished(false);
  }

  return (
    <main>
      <div className="shell">
        <nav className="nav">
          <a className="brand" href="#"><span className="brandmark">W</span><span>WORLD<span style={{color:"var(--lime)"}}>S</span> / KNOWLEDGE ARENA</span></a>
          <div className="navlinks"><a href="#how">How it works</a><a href="#rankings">Rankings</a><a className="pill" href="#play">Play a round ↗</a></div>
        </nav>

        <section className="hero">
          <div>
            <div className="eyebrow">One planet. One knowledge arena.</div>
            <h1>How much does<br/>your country <span>know?</span></h1>
            <p className="lead">Five questions. Players from around the world. Every correct answer adds to your country’s score. Step into the global knowledge arena.</p>
            <div className="actions"><a className="primary" href="#play">Challenge yourself <span aria-hidden="true">→</span></a><a className="secondary" href="#rankings">Explore rankings</a></div>
            <div className="micro">A knowledge competition — not a measure of national intelligence.</div>
          </div>
          <div className="globe-card">
            <div className="globe-label">GLOBAL KNOWLEDGE INDEX · DEMO</div>
            <div className="globe" aria-hidden="true">🌐</div>
            <div className="floatstat stat-a">COUNTRIES PARTICIPATING<b>—</b></div>
            <div className="floatstat stat-b">YOUR NEXT ROUND<b>05 QUESTIONS</b></div>
          </div>
        </section>

        <section className="section" id="how">
          <div className="sectionhead"><div><div className="eyebrow">Simple rules. Global impact.</div><h2>Knowledge travels fast.</h2></div><div className="subtle">A quick round takes about two minutes.</div></div>
          <div className="grid3">
            <article className="card"><div className="cardtop"><span>01 / PLAY</span><span className="tag">5 QUESTIONS</span></div><h3>Take the challenge</h3><p>Answer a balanced set of general-knowledge questions across science, geography, history, maths and sport.</p></article>
            <article className="card"><div className="cardtop"><span>02 / COMPETE</span><span className="tag">LIVE MATCHES</span></div><h3>Face the world</h3><p>Challenge friends or get matched with another player. Every round is a fresh opportunity to score.</p></article>
            <article className="card"><div className="cardtop"><span>03 / CONTRIBUTE</span><span className="tag">COUNTRY SCORE</span></div><h3>Lift your country</h3><p>Your verified result contributes to a transparent, participation-adjusted country leaderboard.</p></article>
          </div>
        </section>

        <section className="section" id="play">
          <div className="playbox">
            <div><div className="eyebrow">Try the demo round</div><h2>Put your knowledge to the test.</h2><p>This is a local demo with five sample questions. Your answers are not submitted to a server and do not affect country rankings.</p><div className="micro">DEMO SCORE · {score} / 5</div></div>
            <div className="quiz">
              {!finished ? <>
                <div className="quizmeta"><span>QUESTION {questionIndex + 1} / 5</span><span>{question.category}</span></div>
                <div className="progress"><span style={{width: progress + "%"}} /></div>
                <h3>{question.question}</h3>
                <div className="answers">{question.answers.map((answer, index) => <button key={answer} className={"answer" + (selected === index ? (index === question.correct ? " correct" : " wrong") : "") + (selected !== null && index === question.correct ? " correct" : "")} onClick={() => choose(index)}>{String.fromCharCode(65 + index)}. {answer}</button>)}</div>
                <div className="feedback">{selected !== null ? (selected === question.correct ? "Correct. " : "Not quite. ") + question.note : "Choose one answer to continue."}</div>
                {selected !== null && <button className="primary" style={{marginTop:8,padding:"10px 15px"}} onClick={next}>{questionIndex === 4 ? "See my result" : "Next question →"}</button>}
              </> : <><div className="eyebrow">ROUND COMPLETE</div><h3 style={{fontSize:26,marginTop:16}}>You scored {score} / 5</h3><p style={{color:"#9baac0",fontSize:13,lineHeight:1.6}}>Nice effort. Keep learning, keep playing.</p><button className="primary" style={{marginTop:12}} onClick={restart}>Play again ↻</button></>}
            </div>
          </div>
        </section>

        <section className="section" id="rankings">
          <div className="sectionhead"><div><div className="eyebrow">The global table</div><h2>Country leaderboard</h2></div><div className="subtle">Illustrative preview · not live data</div></div>
          <div className="ranking">
            <div className="rankrow rankhead"><span>RANK</span><span>COUNTRY</span><span style={{textAlign:"right"}}>DEMO SCORE</span><span style={{textAlign:"right"}}>TREND</span></div>
            {rankings.map((item, index) => <div className="rankrow" key={item.country}><span style={{color:"#8293aa"}}>{String(index + 1).padStart(2,"0")}</span><span className="country"><span className="flag">{item.flag}</span>{item.country}</span><span className="points">{item.score}</span><span className="delta">{item.change}</span></div>)}
          </div>
          <p className="micro">Scores shown are illustrative placeholders. A production leaderboard requires verified player results, minimum participation thresholds and published scoring rules.</p>
        </section>

        <footer className="footer"><span>© 2026 Worlds / Knowledge Arena</span><span>Built for curiosity. Designed for fair play.</span></footer>
      </div>
    </main>
  );
}