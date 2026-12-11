import type { StoryContent } from "../../app/lib/our-story";

const photos = "/images/love/moment";
const kampot = `${photos}/trip-to-kampot`;

export const storyContent: StoryContent = {
  memories: [
    {
      src: `${photos}/our-first-pic-tgt.webp`,
      title: "Our first picture",
      caption: "The first photo of us. I still smile when I look at it.",
      position: "center 36%",
    },
    {
      src: `${kampot}/IMG_1897-compressed.webp`,
      title: "A little escape to Kampot",
      caption: "I would go back in a heartbeat, especially with you.",
    },
    {
      src: `${kampot}/IMG_1872-compressed.webp`,
      title: "The little things",
      caption: "Some of my favorite memories are the ones we never planned.",
    },
    {
      src: `${kampot}/IMG_1939-compressed.webp`,
      title: "A day to keep",
      caption: "I wish I could put days like this in my pocket.",
    },
  ],
  reasons: [
    "The way you check on me and make the whole day feel softer.",
    "How easy it is to laugh with you, even at the smallest things.",
    "The way a regular day feels like a little adventure when you’re there.",
    "How honest we can be with each other, even when it takes courage.",
    "That sweet smile I’m always trying to make happen.",
    "Because after all this time, you’re still the person I want to tell everything to.",
  ],
  future: [
    {
      title: "A trip together",
      promise: "I’ll take the window-seat pictures. You can pick the playlist.",
    },
    {
      title: "Dinner for two",
      promise: "Let’s make something from scratch and laugh if it goes wrong.",
    },
    {
      title: "Movie night",
      promise: "I’ll always save the seat beside me for you.",
    },
    {
      title: "Your birthday",
      promise: "I’ll make time for the little things that make you feel loved.",
    },
    {
      title: "Somewhere new",
      promise: "Pick a place we’ve never been. I’ll go with you.",
    },
  ],
  letter: [
    { at: 0, text: "Dear O Neth," },
    {
      at: 3,
      text: "May 27 was the start of something I’m still grateful for every day. Since then I’ve collected a hundred little reasons to smile, and most of them have something to do with you.",
    },
    {
      at: 15,
      text: "Thank you for the easy days, and for staying close while we figured out the hard ones. I love the life we get to make out of all those ordinary moments.",
    },
    {
      at: 27,
      text: "Here’s to our first 200 days, to the places we’ll go, and to choosing each other again tomorrow.",
    },
    { at: 36, text: "Always yours,\nB Kakada" },
  ],
  extraLetter:
    "If I could go back to the beginning, I’d still walk right up to you. I’d just spend a little longer holding your hand.",
};
