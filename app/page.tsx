import "./home.css";
import "./livre/livre.css";
import { FlowerCorner } from "@/components/botanics";
import BookPromo from "@/components/book/BookPromo";
import Know from "@/components/Know";
import StoryForm from "@/components/StoryForm";

export default function Home() {
  return (
    <main>
      <StoryForm
        know={
          <>
            <Know />
            <BookPromo />
          </>
        }
        bouquets={
          <>
            <FlowerCorner style="pivoines" density={0.6} seed={2} className="hero__fl hero__fl--a" />
            <FlowerCorner style="roses" density={0.5} seed={33} className="hero__fl hero__fl--b" />
          </>
        }
      />
    </main>
  );
}
