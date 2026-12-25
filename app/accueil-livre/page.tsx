import Gateway from "@/components/Gateway";

export { metadata } from "../page";

/** L'accueil avec le livre en premier : proxy.ts le sert à l'adresse « / » aux visiteurs qui ont regardé le livre. */
export default function HomeBookFirst() {
  return <Gateway first="book" />;
}
