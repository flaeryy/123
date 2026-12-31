const paths = {
  login: "M14 3h6v18h-6M3 12h13m-5-5 5 5-5 5",
  register: "M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2h13ZM12 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M19 7v6m-3-3h6",
  globe: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-8 10 0 20 8-10 0-20Z",
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 15v2",
  star: "m12 2 3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5L7 14.5l-5-5 7-1Z",
  timer: "M21 14a9 9 0 1 1-18 0 9 9 0 1 1 18 0M10 2h4m-2 0v3m6 2 2-2m-8 9V9",
  cup: "M6 3h12v6a6 6 0 0 1-12 0zM6 5H2v2q0 5 5 5m11-7h4v2q0 5-5 5M12 15v5m-5 1h10",
  chart: "M3 20h18M5 16v-5m7 5V4m7 12V8",
  bell: "M4 17h16l-2-4V9a6 6 0 0 0-12 0v4zM10 20q2 3 4 0M12 2v1",
  plus: "M12 4v16M4 12h16",
  key: "M14 4a6 6 0 1 1-2 11l-6 6H2v-4l7-7a6 6 0 0 1 5-6zM16 8v.5",
  bolt: "M14 2 3 14h8l-1 8 11-13h-9z",
};

export default function Icon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>;
}
