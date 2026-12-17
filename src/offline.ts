import { avatar, solids, decor, type Box } from "./world";
import type { View } from "./controller";
export async function create(canvas: HTMLCanvasElement): Promise<View> {
  const gl = canvas.getContext("webgl2", { antialias: true });
  if (!gl) throw Error("WebGL 2 is unavailable");
  const program = gl.createProgram()!;
  for (const [type, source] of [
    [
      gl.VERTEX_SHADER,
      `#version 300 es
    layout(location=0) in vec3 point;
    layout(location=1) in vec3 colour;
    uniform vec3 eye, offset;
    uniform vec4 basis, model;
    uniform float aspect;
    out vec3 tint;
    void main(){
      vec3 v=vec3(point.x*model.x+point.z*model.y,point.y*model.z,point.z*model.x-point.x*model.y)+offset-eye;
      float x=v.x*basis.x-v.z*basis.y;
      float z=v.x*basis.y+v.z*basis.x;
      float depth=z*basis.z-v.y*basis.w;
      gl_Position=vec4(x*model.w/aspect,(v.y*basis.z+z*basis.w)*model.w,depth*1.002-0.16,depth);
      tint=mix(colour,vec3(.83,.9,.95),smoothstep(14.,70.,depth)*.78);
    }`,
    ],
    [
      gl.FRAGMENT_SHADER,
      `#version 300 es
    precision highp float;
    in vec3 tint;
    out vec4 pixel;
    void main(){pixel=vec4(tint,1.);}`,
    ],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(shader)!);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw Error("Shader link failed");
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0.81, 0.89, 0.94, 1);
  const values: number[] = [];
  function append(b: Box) {
    const rgb = [1, 3, 5].map(
      (i) => parseInt(b.colour.slice(i, i + 2), 16) / 255,
    );
    for (const [a, c, d, e, light] of [
      [0, 1, 3, 2, 0.65],
      [4, 5, 7, 6, 0.81],
      [0, 2, 6, 4, 0.73],
      [1, 3, 7, 5, 0.89],
      [0, 1, 5, 4, 0.5],
      [2, 3, 7, 6, 1],
    ]) {
      for (const i of [a, c, d, a, d, e]) {
        const y = (i & 2 ? 0.5 : -0.5) * b.h,
          z = (i & 4 ? 0.5 : -0.5) * b.d;
        values.push(
          b.x + (i & 1 ? 0.5 : -0.5) * b.w,
          b.y + y * Math.cos(b.angle) - z * Math.sin(b.angle),
          b.z + z * Math.cos(b.angle) + y * Math.sin(b.angle),
          ...rgb.map((n) => n * light),
        );
      }
    }
  }
  [...solids, ...decor].forEach(append);
  const count = values.length / 6;
  avatar(0, 0, 0).forEach(append);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(values), gl.STATIC_DRAW);
  for (const i of [0, 1]) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12);
  }
  const [eye, basis, aspect, offset] = ["eye", "basis", "aspect", "offset"].map(
    (k) => gl.getUniformLocation(program, k),
  );
  return {
    name: "WebGL 2 / offline",
    draw(p, v, y, t, fov) {
      const model = gl.getUniformLocation(program, "model");
      const focal = 1 / Math.tan((fov * Math.PI) / 360);
      gl.uniform4f(model, 1, 0, 1, focal);
      if (canvas.width !== innerWidth || canvas.height !== innerHeight) {
        canvas.width = innerWidth;
        canvas.height = innerHeight;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform3f(eye, v.x, v.y, v.z);
      gl.uniform4f(basis, Math.cos(y), Math.sin(y), Math.cos(t), Math.sin(t));
      gl.uniform1f(aspect, canvas.width / canvas.height);
      gl.uniform3f(offset, 0, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, count);
      if (Math.hypot(v.x - p.x, v.z - p.z) < 0.62) return;
      gl.uniform4f(
        model,
        Math.cos(p.facing),
        Math.sin(p.facing),
        p.height / 1.81,
        focal,
      );
      gl.uniform3f(offset, p.x, p.y, p.z);
      gl.drawArrays(gl.TRIANGLES, count, values.length / 6 - count);
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}
