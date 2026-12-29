import { useEffect, useRef, useState } from "react";
import * as T from "three";
import { Pause, Play } from "lucide-react";

function dial() {
  const c = document.createElement("canvas");
  c.width = c.height = 1024;
  const p = c.getContext("2d")!;
  p.translate(512, 512);
  const g = p.createRadialGradient(-220, -260, 6, 0, 0, 536);
  g.addColorStop(0, "#22464e");
  g.addColorStop(0.53, "#0f303a");
  g.addColorStop(0.92, "#04121f");
  g.addColorStop(1, "#071820");
  p.fillStyle = g;
  p.fillRect(-512, -512, 1024, 1024);
  function ring(r: number, col: string, line: number) {
    p.beginPath();
    p.arc(0, 0, r, 0, Math.PI * 2);
    p.lineWidth = line;
    p.strokeStyle = col;
    p.stroke();
  }
  for (let i = 0; i < 7; i++) ring(70 + i * 47, "rgba(125,208,214,.16)", 1.5);
  for (let i = 0; i < 120; i++) {
    p.save();
    p.rotate((i * Math.PI) / 60);
    p.fillStyle = i % 5 ? "#bba785" : "#ffda92";
    p.fillRect(-1.7, -478, i % 5 ? 3 : 5, i % 5 ? 17 : 37);
    if (i % 5 === 0) {
      p.fillStyle = "#ffdaa1";
      p.textAlign = "center";
      p.font = "500 20px sans-serif";
      if (i % 30) p.fillText(String(i * 3), 0, -412);
      p.beginPath();
      p.moveTo(0, -327);
      p.lineTo(0, -65);
      p.strokeStyle = "#497279";
      p.lineWidth = 1;
      p.stroke();
    }
    p.restore();
  }
  ring(487, "#ffeeac", 3);
  ring(395, "#9b854e", 2);
  ring(370, "#816634", 1);
  ring(329, "#a38956", 2);
  for (let i = 0; i < 4; i++) {
    p.fillStyle = i ? "#f7dab1" : "#ffae53";
    p.font = "bold 74px Georgia,serif";
    p.textAlign = "center";
    p.fillText("NESW"[i], 0, -363);
    p.rotate(Math.PI / 2);
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function makeCompass(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: true,
    premultipliedAlpha: true,
  });
  if (!gl) return;
  const renderer = new T.WebGLRenderer({
    canvas,
    context: gl,
    alpha: true,
    antialias: true,
  });
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(34, 1, 0.1, 50);
  camera.position.z = 5.8;
  const root = new T.Group();
  scene.add(root);
  const brass = new T.MeshStandardMaterial({
    color: 0xffb957,
    metalness: 0.63,
    roughness: 0.25,
  });
  const shine = new T.MeshStandardMaterial({
    color: 0xffdf98,
    metalness: 0.48,
    roughness: 0.23,
  });
  const steel = new T.MeshStandardMaterial({
    color: 0x1b3e46,
    metalness: 0.46,
    roughness: 0.35,
  });
  const bevel = (
    r: number,
    w: number,
    z: number,
    material: T.Material,
    parent = root,
  ) => {
    const tor = new T.Mesh(new T.TorusGeometry(r, w, 10, 128), material);
    tor.position.z = z;
    parent.add(tor);
    return tor;
  };
  const disk = new T.Mesh(
    new T.CylinderGeometry(1.175, 1.145, 0.205, 128),
    steel,
  );
  disk.rotation.x = Math.PI / 2;
  disk.position.z = -0.09;
  root.add(disk);
  bevel(1.15, 0.032, -0.17, brass);
  bevel(1.18, 0.038, -0.025, shine);
  bevel(1.12, 0.055, 0.045, brass);
  bevel(1.061, 0.013, 0.074, shine);
  const map = dial(),
    face = new T.Mesh(
      new T.CircleGeometry(1.1, 128),
      new T.MeshBasicMaterial({ map }),
    );
  face.position.z = 0.03;
  root.add(face);
  const pointers = new T.Group();
  root.add(pointers);
  pointers.position.z = 0.085;
  function point(
    parent: T.Group,
    angle: number,
    len: number,
    width: number,
    col: number,
    z = 0,
  ) {
    const geom = new T.BufferGeometry();
    const points = [
      -width,
      0,
      0,
      0,
      len,
      0,
      0,
      0,
      0.1,
      0,
      0,
      0.1,
      0,
      len,
      0,
      width,
      0,
      0,
    ];
    geom.setAttribute("position", new T.Float32BufferAttribute(points, 3));
    geom.computeVertexNormals();
    const p = new T.Mesh(
      geom,
      new T.MeshStandardMaterial({
        color: col,
        metalness: 0.43,
        roughness: 0.27,
        side: T.DoubleSide,
        flatShading: true,
      }),
    );
    p.rotation.z = angle;
    p.position.z = z;
    parent.add(p);
  }
  for (let i = 0; i < 8; i++)
    point(
      pointers,
      (i * Math.PI) / 4,
      i % 2 ? 0.46 : 0.652,
      0.105,
      i % 2 ? 0x75939a : 0xe7b167,
      -0.038,
    );
  const needle = new T.Group();
  pointers.add(needle);
  point(needle, 0, 0.913, 0.127, 0xff842e, 0.085);
  point(needle, Math.PI, 0.9, 0.127, 0xc4e9ed, 0.085);
  bevel(0.112, 0.024, 0.276, shine, pointers);
  const pin = new T.Mesh(new T.SphereGeometry(0.092, 24, 20), brass);
  pin.position.z = 0.284;
  pointers.add(pin);
  const orbit = new T.Group();
  root.add(orbit);
  const lite = new T.MeshBasicMaterial({
    color: 0xffcd78,
    transparent: true,
    opacity: 0.66,
  });
  bevel(1.39, 0.004, 0, lite, orbit);
  const satellite = new T.Mesh(
    new T.SphereGeometry(0.034, 12, 8),
    new T.MeshBasicMaterial({ color: 0xffffd4 }),
  );
  satellite.position.y = 1.39;
  orbit.add(satellite);
  const light = (x: number, y: number, z: number, col: number, i: number) => {
    const l = new T.DirectionalLight(col, i);
    l.position.set(x, y, z);
    scene.add(l);
  };
  light(-3, 5, 4, 0xfff2d2, 3.5);
  light(2, -1, 2, 0xffc56d, 2.3);
  light(4, 1, -2, 0x8ad9fe, 5);
  scene.add(new T.HemisphereLight(0xfff9e7, 0x9ab4c5, 1.35));
  const dust = new T.BufferGeometry();
  const pos = Array.from(
    { length: 300 },
    (_, i) => Math.sin((i + 5) * 721.93) * 1.9,
  );
  dust.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  const sky = new T.Points(
    dust,
    new T.PointsMaterial({
      color: 0xffd69a,
      size: 0.012,
      transparent: true,
      opacity: 0.65,
    }),
  );
  scene.add(sky);
  let x = 0,
    y = 0,
    px = 0,
    py = 0;
  const tilt = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    x = Math.max(-1, Math.min(1, (e.clientX / innerWidth - 0.6) * 2));
    y = Math.max(-1, Math.min(1, e.clientY / 340 - 0.5));
  };
  const resize = () => {
    const side = Math.min(
      850,
      Math.ceil(canvas.clientWidth * Math.min(devicePixelRatio || 1, 2)),
    );
    renderer.setSize(side, side, false);
    renderer.render(scene, camera);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();
  let t = 0,
    last = 0,
    frame = 0,
    visible = true,
    enabled = true;
  function render() {
    px += (x - px) * 0.07;
    py += (y - py) * 0.07;
    root.rotation.set(
      -0.41 + 0.1 * Math.sin(t * 0.73) + py * 0.19,
      -0.36 + 0.16 * Math.cos(t * 0.58) + px * 0.29,
      0.12 + 0.12 * Math.sin(t * 0.55),
    );
    root.position.y = Math.sin(t * 1.35) * 0.08;
    needle.rotation.z = -0.61 + 0.17 * Math.sin(t * 1.8) - px * 0.34;
    orbit.rotation.set(0.14, 0.18, t * 0.34);
    sky.rotation.z = t * 0.025;
    renderer.render(scene, camera);
  }
  function draw(now: number) {
    frame = 0;
    if (!visible || !enabled || document.hidden) return;
    if (now - last > 32) {
      t += Math.min(50, now - last) / 1000;
      last = now;
      render();
    }
    frame = requestAnimationFrame(draw);
  }
  const start = () => {
    if (!frame && visible && enabled && !document.hidden)
      frame = requestAnimationFrame(draw);
  };
  const io = new IntersectionObserver(([el]) => {
    visible = el.isIntersecting;
    start();
  });
  io.observe(canvas);
  document.addEventListener("visibilitychange", start);
  window.addEventListener("pointermove", tilt);
  render();
  return {
    run(on: boolean) {
      enabled = on;
      if (on) start();
      else render();
    },
    dispose() {
      enabled = false;
      cancelAnimationFrame(frame);
      io.disconnect();
      ro.disconnect();
      window.removeEventListener("pointermove", tilt);
      document.removeEventListener("visibilitychange", start);
      scene.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.Points) {
          o.geometry.dispose();
          o.material.dispose();
        }
      });
      map.dispose();
      renderer.dispose();
    },
  };
}

function Rose() {
  return (
    <svg className="rose" viewBox="-150 -150 300 300" aria-hidden="true">
      <defs>
        <linearGradient id="rim" x2=".9" y2=".7">
          <stop stopColor="#fffad5" />
          <stop offset=".42" stopColor="#b17337" />
          <stop offset=".6" stopColor="#ffdc86" />
          <stop offset="1" stopColor="#a7612d" />
        </linearGradient>
        <radialGradient id="plate">
          <stop stopColor="#244b56" />
          <stop offset="1" stopColor="#051827" />
        </radialGradient>
      </defs>
      <circle r="139" fill="none" stroke="#ffce88" strokeWidth=".8" />
      <circle r="119" fill="url(#plate)" stroke="url(#rim)" strokeWidth="10" />
      <circle
        r="98"
        fill="none"
        stroke="#e3c58e"
        strokeWidth="9"
        strokeDasharray="1 4.13"
      />
      {Array.from("NESW").map((n, i) => (
        <text
          key={n}
          transform={"rotate(" + 90 * i + ")"}
          fill="#fbce8d"
          textAnchor="middle"
          y="-76"
          fontSize="14"
        >
          {n}
        </text>
      ))}
      {Array.from({ length: 8 }, (_, i) => (
        <path
          key={i}
          transform={"rotate(" + i * 45 + ")"}
          d={"M-11 0L0 -" + (i % 2 ? 45 : 68) + "L11 0Z"}
          fill="url(#rim)"
        />
      ))}
      <g className="needle">
        <path d="M-11 0L0 -86L11 0Z" fill="#ff913b" />
        <path d="M-11 0L0 86L11 0Z" fill="#cde7ed" />
      </g>
      <circle r="8" fill="url(#rim)" />
    </svg>
  );
}
export function Compass({ label }: { label: string }) {
  const ref = useRef<HTMLCanvasElement>(null),
    obj = useRef<ReturnType<typeof makeCompass>>(undefined);
  const [still, setStill] = useState(
    () =>
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || false,
  );
  const [ok, setOk] = useState(false);
  useEffect(() => {
    try {
      if (
        ref.current &&
        window.WebGL2RenderingContext &&
        window.IntersectionObserver &&
        window.ResizeObserver
      ) {
        obj.current = makeCompass(ref.current);
        setOk(!!obj.current);
      }
    } catch {
      setOk(false);
    }
    const fallback = () => {
        obj.current?.run(false);
        setOk(false);
      },
      el = ref.current;
    el?.addEventListener("webglcontextlost", fallback);
    return () => {
      obj.current?.dispose();
      el?.removeEventListener("webglcontextlost", fallback);
    };
  }, []);
  useEffect(() => obj.current?.run(!still), [still]);
  return (
    <div className={"instrument" + (still ? " still" : "")}>
      {!ok && <Rose />}
      <canvas ref={ref} style={{ opacity: ok ? 1 : 0 }} aria-hidden="true" />
      <button
        type="button"
        className="motion"
        aria-label={label}
        title={label}
        aria-pressed={still}
        onClick={() => setStill(!still)}
      >
        {still ? <Play size={15} /> : <Pause size={15} />}
      </button>
    </div>
  );
}
