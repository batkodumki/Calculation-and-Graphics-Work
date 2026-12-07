'use strict';

let gl;
let surface;
let shProgram;
let spaceball;
let textures = {};
let markerProgram;
let markerBuffer;
let lightAngle = 0;
const LIGHT_RADIUS = 2.0;
const LIGHT_HEIGHT = 1.0;

let pivotU = 0;
let pivotV = Math.PI;
let texRotation = 0;
const PIVOT_STEP_FRACTION = 0.02;
const ROTATION_STEP = deg2rad(5);

function deg2rad(angle) {
    return angle * Math.PI / 180;
}

function Model(name) {
    this.name = name;
    this.iVertexBuffer = gl.createBuffer();
    this.iNormalBuffer = gl.createBuffer();
    this.iTangentBuffer = gl.createBuffer();
    this.iTexCoordBuffer = gl.createBuffer();
    this.iIndexBuffer = gl.createBuffer();
    this.count = 0;

    this.BufferData = function(vertices, normals, tangents, texCoords, indices) {

        gl.bindBuffer(gl.ARRAY_BUFFER, this.iVertexBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.iNormalBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(normals), gl.STATIC_DRAW);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.iTangentBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(tangents), gl.STATIC_DRAW);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.iTexCoordBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(texCoords), gl.STATIC_DRAW);

        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.iIndexBuffer);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);

        this.count = indices.length;
    }

    this.Draw = function() {

        gl.bindBuffer(gl.ARRAY_BUFFER, this.iVertexBuffer);
        gl.vertexAttribPointer(shProgram.iAttribVertex, 3, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(shProgram.iAttribVertex);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.iNormalBuffer);
        gl.vertexAttribPointer(shProgram.iAttribNormal, 3, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(shProgram.iAttribNormal);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.iTangentBuffer);
        gl.vertexAttribPointer(shProgram.iAttribTangent, 3, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(shProgram.iAttribTangent);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.iTexCoordBuffer);
        gl.vertexAttribPointer(shProgram.iAttribTexCoord, 2, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(shProgram.iAttribTexCoord);

        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.iIndexBuffer);
        gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
    }
}

function ShaderProgram(name, program) {

    this.name = name;
    this.prog = program;

    this.iAttribVertex = -1;
    this.iAttribNormal = -1;
    this.iAttribTangent = -1;
    this.iAttribTexCoord = -1;
    this.iDiffuseMap = -1;
    this.iSpecularMap = -1;
    this.iNormalMap = -1;
    this.iUseNormalMap = -1;
    this.iModelViewMatrix = -1;
    this.iProjectionMatrix = -1;
    this.iNormalMatrix = -1;
    this.iLightPosition = -1;
    this.iTexPivot = -1;
    this.iTexAngle = -1;

    this.Use = function() {
        gl.useProgram(this.prog);
    }
}

function draw() { 
    gl.clearColor(0,0,0,1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    
    let projection = m4.perspective(Math.PI/8, 1, 8, 12); 
    
    let modelView = spaceball.getViewMatrix();

    let rotateToPointZero = m4.axisRotation([0.707,0.707,0], 0.7);
    let translateToPointZero = m4.translation(0,0,-10);

    let matAccum0 = m4.multiply(rotateToPointZero, modelView );
    let matAccum1 = m4.multiply(translateToPointZero, matAccum0 );

    let nm = m4.transpose(m4.inverse(matAccum1));
    let normalMatrix = [nm[0], nm[1], nm[2],
                        nm[4], nm[5], nm[6],
                        nm[8], nm[9], nm[10]];

    let lightWorld = [LIGHT_RADIUS * Math.cos(lightAngle),
                      LIGHT_HEIGHT,
                      LIGHT_RADIUS * Math.sin(lightAngle)];
    let lightEye = m4.transformPoint(matAccum1, lightWorld);

    gl.uniformMatrix4fv(shProgram.iModelViewMatrix, false, matAccum1);
    gl.uniformMatrix4fv(shProgram.iProjectionMatrix, false, projection);
    gl.uniformMatrix3fv(shProgram.iNormalMatrix, false, normalMatrix);
    gl.uniform3fv(shProgram.iLightPosition, lightEye);

    const units = [['diffuse', shProgram.iDiffuseMap],
                   ['specular', shProgram.iSpecularMap],
                   ['normal', shProgram.iNormalMap]];
    units.forEach(([name, loc], unit) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, textures[name]);
        gl.uniform1i(loc, unit);
    });
    gl.uniform1i(shProgram.iUseNormalMap,
                 document.getElementById("useNormalMap").checked ? 1 : 0);

    gl.uniform2fv(shProgram.iTexPivot, texturePivot());
    gl.uniform1f(shProgram.iTexAngle, texRotation);

    surface.Draw();
    drawMarker(matAccum1, projection);
}

function drawMarker(modelView, projection) {
    const p = SURFACE.point(pivotU, pivotV);
    const q = SURFACE.point(pivotU + 1e-4, pivotV), w = SURFACE.point(pivotU, pivotV + 1e-4);
    let a = [q[0]-p[0], q[1]-p[1], q[2]-p[2]], b = [w[0]-p[0], w[1]-p[1], w[2]-p[2]];
    let n = [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    const pos = [p[0] + 0.02*n[0]/l, p[1] + 0.02*n[1]/l, p[2] + 0.02*n[2]/l];

    gl.useProgram(markerProgram.prog);
    gl.uniformMatrix4fv(markerProgram.iModelViewMatrix, false, modelView);
    gl.uniformMatrix4fv(markerProgram.iProjectionMatrix, false, projection);
    gl.bindBuffer(gl.ARRAY_BUFFER, markerBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pos), gl.DYNAMIC_DRAW);
    gl.vertexAttribPointer(markerProgram.iAttribVertex, 3, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(markerProgram.iAttribVertex);
    gl.drawArrays(gl.POINTS, 0, 1);

    shProgram.Use();
    gl.disableVertexAttribArray(markerProgram.iAttribVertex);
}

function animate(time) {
    lightAngle = time * 0.001;
    draw();
    requestAnimationFrame(animate);
}

const PARABOLA_A     = 0.3;
const PARABOLA_ALPHA = deg2rad(30);
const PARABOLA_RHO0  = 0.5;
const PARABOLA_Z0    = -0.5;
const T_MIN = -1.5, T_MAX = 1.5;

function surfacePoint(t, phi) {
    const c = Math.cos(PARABOLA_ALPHA), s = Math.sin(PARABOLA_ALPHA);
    const rho = PARABOLA_RHO0 + t * c - PARABOLA_A * t * t * s;
    const z   = PARABOLA_Z0   + t * s + PARABOLA_A * t * t * c;
    return [rho * Math.cos(phi), rho * Math.sin(phi), z];
}

const SURFACE = {
    uMin: T_MIN, uMax: T_MAX,
    vMin: 0,     vMax: 2 * Math.PI,
    wrapU: false,
    wrapV: true,
    point: surfacePoint
};

function CalculateFacetAreaWeightedNormals(vertices, indices, nu, nv, wrapU, wrapV) {
    const normals = new Array(vertices.length).fill(0);

    for (let t = 0; t < indices.length; t += 3) {
        const i0 = indices[t], i1 = indices[t + 1], i2 = indices[t + 2];
        const p0 = vertices.slice(i0 * 3, i0 * 3 + 3);
        const p1 = vertices.slice(i1 * 3, i1 * 3 + 3);
        const p2 = vertices.slice(i2 * 3, i2 * 3 + 3);
        const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
        const e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
        const n = [e1[1] * e2[2] - e1[2] * e2[1],
                   e1[2] * e2[0] - e1[0] * e2[2],
                   e1[0] * e2[1] - e1[1] * e2[0]];
        for (const i of [i0, i1, i2]) {
            normals[i * 3]     += n[0];
            normals[i * 3 + 1] += n[1];
            normals[i * 3 + 2] += n[2];
        }
    }

    const idx = (i, j) => (j * (nu + 1) + i) * 3;
    const merge = (a, b) => {
        for (let k = 0; k < 3; k++) {
            const s = normals[a + k] + normals[b + k];
            normals[a + k] = s;
            normals[b + k] = s;
        }
    };
    if (wrapU) {
        for (let j = 0; j <= nv; j++) merge(idx(0, j), idx(nu, j));
    }
    if (wrapV) {
        for (let i = 0; i <= nu; i++) merge(idx(i, 0), idx(i, nv));
    }

    for (let i = 0; i < normals.length; i += 3) {
        const len = Math.hypot(normals[i], normals[i + 1], normals[i + 2]);
        if (len > 1e-12) {
            normals[i] /= len; normals[i + 1] /= len; normals[i + 2] /= len;
        } else {
            normals[i] = 0; normals[i + 1] = 0; normals[i + 2] = 1;
        }
    }
    return normals;
}

const TEX_REPEAT_U = 2;
const TEX_REPEAT_V = 4;

function surfaceTangent(u, v) {
    const h = 1e-4;
    const a = SURFACE.point(u + h, v), b = SURFACE.point(u - h, v);
    const t = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const len = Math.hypot(t[0], t[1], t[2]) || 1;
    return [t[0] / len, t[1] / len, t[2] / len];
}

function texturePivot() {
    return [(pivotU - SURFACE.uMin) / (SURFACE.uMax - SURFACE.uMin) * TEX_REPEAT_U,
            (pivotV - SURFACE.vMin) / (SURFACE.vMax - SURFACE.vMin) * TEX_REPEAT_V];
}

function movePivot(du, dv) {
    pivotU = Math.min(SURFACE.uMax, Math.max(SURFACE.uMin,
             pivotU + du * (SURFACE.uMax - SURFACE.uMin)));
    const rangeV = SURFACE.vMax - SURFACE.vMin;
    pivotV = SURFACE.vMin + (((pivotV + dv * rangeV - SURFACE.vMin) % rangeV) + rangeV) % rangeV;
    updateInfo();
}

function rotateTexture(delta) {
    texRotation += delta;
    texRotation = Math.atan2(Math.sin(texRotation), Math.cos(texRotation));
    document.getElementById("sliderAngle").value = Math.round(texRotation * 180 / Math.PI);
    updateInfo();
}

function updateInfo() {
    document.getElementById("valuePivot").textContent =
        "u = " + pivotU.toFixed(3) + ",  v = " + pivotV.toFixed(3);
    document.getElementById("valueAngle").textContent =
        Math.round(texRotation * 180 / Math.PI) + "\u00B0";
}

function onKeyDown(event) {
    const step = PIVOT_STEP_FRACTION;
    switch (event.code) {
        case "KeyA": movePivot(-step, 0); break;
        case "KeyD": movePivot( step, 0); break;
        case "KeyW": movePivot(0,  step); break;
        case "KeyS": movePivot(0, -step); break;
        case "KeyQ": rotateTexture( ROTATION_STEP); break;
        case "KeyE": rotateTexture(-ROTATION_STEP); break;
        case "KeyR": texRotation = 0; rotateTexture(0); break;
        default: return;
    }
    event.preventDefault();
}

function CreateSurfaceData(nu, nv)
{
    const vertices = [];
    const tangents = [];
    const texCoords = [];
    const indices = [];

    for (let j = 0; j <= nv; j++) {
        const v = SURFACE.vMin + (SURFACE.vMax - SURFACE.vMin) * j / nv;
        for (let i = 0; i <= nu; i++) {
            const u = SURFACE.uMin + (SURFACE.uMax - SURFACE.uMin) * i / nu;
            vertices.push(...SURFACE.point(u, v));
            tangents.push(...surfaceTangent(u, v));
            texCoords.push(i / nu * TEX_REPEAT_U, j / nv * TEX_REPEAT_V);
        }
    }

    for (let j = 0; j < nv; j++) {
        for (let i = 0; i < nu; i++) {
            const a = j * (nu + 1) + i;
            const b = a + 1;
            const c = a + (nu + 1);
            const d = c + 1;
            indices.push(a, b, c,  b, d, c);
        }
    }

    const normals = CalculateFacetAreaWeightedNormals(
        vertices, indices, nu, nv, SURFACE.wrapU, SURFACE.wrapV);

    return { vertices, normals, tangents, texCoords, indices };
}

function UpdateSurface() {
    const nu = parseInt(document.getElementById("sliderU").value);
    const nv = parseInt(document.getElementById("sliderV").value);
    document.getElementById("valueU").textContent = nu;
    document.getElementById("valueV").textContent = nv;

    const data = CreateSurfaceData(nu, nv);
    surface.BufferData(data.vertices, data.normals, data.tangents, data.texCoords, data.indices);
}

function LoadTexture(url) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE,
                  new Uint8Array([128, 128, 255, 255]));

    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    };
    image.src = url;
    return texture;
}

function initGL() {
    let prog = createProgram( gl, vertexShaderSource, fragmentShaderSource );

    shProgram = new ShaderProgram('Basic', prog);
    shProgram.Use();

    shProgram.iAttribVertex     = gl.getAttribLocation(prog, "vertex");
    shProgram.iAttribNormal     = gl.getAttribLocation(prog, "normal");
    shProgram.iModelViewMatrix  = gl.getUniformLocation(prog, "ModelViewMatrix");
    shProgram.iProjectionMatrix = gl.getUniformLocation(prog, "ProjectionMatrix");
    shProgram.iNormalMatrix     = gl.getUniformLocation(prog, "NormalMatrix");
    shProgram.iLightPosition    = gl.getUniformLocation(prog, "lightPosition");
    shProgram.iAttribTangent    = gl.getAttribLocation(prog, "tangent");
    shProgram.iAttribTexCoord   = gl.getAttribLocation(prog, "texCoord");
    shProgram.iDiffuseMap       = gl.getUniformLocation(prog, "diffuseMap");
    shProgram.iSpecularMap      = gl.getUniformLocation(prog, "specularMap");
    shProgram.iNormalMap        = gl.getUniformLocation(prog, "normalMap");
    shProgram.iUseNormalMap     = gl.getUniformLocation(prog, "useNormalMap");

    shProgram.iTexPivot         = gl.getUniformLocation(prog, "texPivot");
    shProgram.iTexAngle         = gl.getUniformLocation(prog, "texAngle");

    const mprog = createProgram(gl, markerVertexShaderSource, markerFragmentShaderSource);
    markerProgram = {
        prog: mprog,
        iAttribVertex: gl.getAttribLocation(mprog, "vertex"),
        iModelViewMatrix: gl.getUniformLocation(mprog, "ModelViewMatrix"),
        iProjectionMatrix: gl.getUniformLocation(mprog, "ProjectionMatrix")
    };
    markerBuffer = gl.createBuffer();

    textures.diffuse  = LoadTexture("textures/diffuse.png");
    textures.specular = LoadTexture("textures/specular.png");
    textures.normal   = LoadTexture("textures/normal.png");

    surface = new Model('Surface');
    UpdateSurface();

    gl.enable(gl.DEPTH_TEST);
}

function createProgram(gl, vShader, fShader) {
    let vsh = gl.createShader( gl.VERTEX_SHADER );
    gl.shaderSource(vsh,vShader);
    gl.compileShader(vsh);
    if ( ! gl.getShaderParameter(vsh, gl.COMPILE_STATUS) ) {
        throw new Error("Error in vertex shader:  " + gl.getShaderInfoLog(vsh));
     }
    let fsh = gl.createShader( gl.FRAGMENT_SHADER );
    gl.shaderSource(fsh, fShader);
    gl.compileShader(fsh);
    if ( ! gl.getShaderParameter(fsh, gl.COMPILE_STATUS) ) {
       throw new Error("Error in fragment shader:  " + gl.getShaderInfoLog(fsh));
    }
    let prog = gl.createProgram();
    gl.attachShader(prog,vsh);
    gl.attachShader(prog, fsh);
    gl.linkProgram(prog);
    if ( ! gl.getProgramParameter( prog, gl.LINK_STATUS) ) {
       throw new Error("Link error in program:  " + gl.getProgramInfoLog(prog));
    }
    return prog;
}

function init() {
    let canvas;
    try {
        canvas = document.getElementById("webglcanvas");
        gl = canvas.getContext("webgl");
        if ( ! gl ) {
            throw "Browser does not support WebGL";
        }
    }
    catch (e) {
        document.getElementById("canvas-holder").innerHTML =
            "<p>Sorry, could not get a WebGL graphics context.</p>";
        return;
    }
    try {
        initGL();
    }
    catch (e) {
        document.getElementById("canvas-holder").innerHTML =
            "<p>Sorry, could not initialize the WebGL graphics context: " + e + "</p>";
        return;
    }

    spaceball = new TrackballRotator(canvas, draw, 0);

    document.getElementById("sliderU").addEventListener("input", UpdateSurface);
    document.getElementById("sliderV").addEventListener("input", UpdateSurface);

    document.getElementById("sliderAngle").addEventListener("input", (e) => {
        texRotation = deg2rad(parseInt(e.target.value));
        updateInfo();
    });
    window.addEventListener("keydown", onKeyDown);
    updateInfo();

    requestAnimationFrame(animate);
}
