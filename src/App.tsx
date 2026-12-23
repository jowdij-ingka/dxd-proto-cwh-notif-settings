import { useState } from "react";
import Button from "@ingka/button";
import Text from "@ingka/text";
import "./App.css";

const ideas = [
  {
    label: "A small experiment",
    title: "Make room for a slower morning.",
    body: "Start with one question you want to explore. This page is yours to change.",
  },
  {
    label: "A product thought",
    title: "What would make choosing easier?",
    body: "Try a different interaction, then share it with a teammate for feedback.",
  },
  {
    label: "A service moment",
    title: "Help people feel in control.",
    body: "Prototype the moment that matters, without needing a finished product.",
  },
];

function App() {
  const [count, setCount] = useState(0);
  const idea = ideas[count % ideas.length]!;

  return (
    <main className="prototype-shell">
      <header className="prototype-header">
        <Text tagName="span" textStyle="Heading.XS">
          DXD Playground
        </Text>
        <span className="prototype-header__status">Blank starter</span>
      </header>

      <section className="prototype-stage" aria-live="polite">
        <p className="prototype-stage__eyebrow">{idea.label}</p>
        <Text tagName="h1" textStyle="Heading.L">
          {idea.title}
        </Text>
        <Text tagName="p" textStyle="Body.L">
          {idea.body}
        </Text>
        <Button
          type="primary"
          text="Try another direction"
          onClick={() => setCount((current) => current + 1)}
        />
      </section>

      <footer className="prototype-footer">
        <Text tagName="span" textStyle="Body.S">
          Built for exploration. Replace this screen with your idea.
        </Text>
      </footer>
    </main>
  );
}

export default App;
