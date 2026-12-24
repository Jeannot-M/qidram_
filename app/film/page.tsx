import type { Metadata } from "next";
import "../home.css";
import "../livre/livre.css";
import { FlowerCorner } from "@/components/botanics";
import BookPromo from "@/components/book/BookPromo";
import Know from "@/components/Know";
import StoryForm from "@/components/StoryForm";

export const metadata: Metadata = {
  title: "Votre histoire d’amour, en vidéo · Qidram",
  description: "Deux photos, votre histoire avec vos mots, et nous en faisons une vidéo animée à offrir et à garder.",
};

/** La page des pubs « film » (movie.qidram.com) : tout sur la vidéo. */
export default function FilmPage() {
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
