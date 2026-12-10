import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { SIZE, type Pose, type Thing } from '../sim/model'

const UNIT = 0.025
const point = (x:number, z:number, y=0) => new THREE.Vector3((x-SIZE/2)*UNIT,y,(z-SIZE/2)*UNIT)

export default function Scene3D({things,pose,servo,zoom}:{things:Thing[];pose:Pose;servo:number;zoom:number}) {
  const host=useRef<HTMLDivElement>(null), poseRef=useRef(pose), servoRef=useRef(servo), zoomRef=useRef(zoom)
  poseRef.current=pose;servoRef.current=servo;zoomRef.current=zoom
  useEffect(()=>{
    const root=host.current;if(!root)return
    const scene=new THREE.Scene();scene.background=new THREE.Color('#c8c0ad');scene.fog=new THREE.Fog('#c8c0ad',30,62)
    const camera=new THREE.PerspectiveCamera(42,1,.1,120)
    const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;root.appendChild(renderer.domElement)
    scene.add(new THREE.HemisphereLight('#eff2df','#514a3c',2.1))
    const sun=new THREE.DirectionalLight('#fff0cf',3);sun.position.set(-12,22,10);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-18;sun.shadow.camera.right=18;sun.shadow.camera.top=18;sun.shadow.camera.bottom=-18;scene.add(sun)
    const floor=new THREE.Mesh(new THREE.PlaneGeometry(25,25),new THREE.MeshStandardMaterial({color:'#c6b89a',roughness:.92}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor)
    const grid=new THREE.GridHelper(25,25,'#766f60','#a59a80');grid.position.y=.012;const gm=grid.material as THREE.Material;gm.transparent=true;gm.opacity=.32;scene.add(grid)
    const borderMat=new THREE.MeshStandardMaterial({color:'#55584e',roughness:.85})
    for(const [x,z,w,d] of [[0,-12.62,25.3,.24],[0,12.62,25.3,.24],[-12.62,0,.24,25.3],[12.62,0,.24,25.3]] as number[][]){const wall=new THREE.Mesh(new THREE.BoxGeometry(w,.46,d),borderMat);wall.position.set(x,.23,z);wall.castShadow=true;wall.receiveShadow=true;scene.add(wall)}
    const objectGroup=new THREE.Group();scene.add(objectGroup)
    const mat=(color:string,roughness=.78)=>new THREE.MeshStandardMaterial({color,roughness})
    const wallMat=mat('#303b36'),wallTop=mat('#667368'),fireMat=mat('#f0c542'),flameMat=new THREE.MeshStandardMaterial({color:'#ff6b2f',emissive:'#e84313',emissiveIntensity:1.4,roughness:.5}),skin=mat('#e5ad91'),cloth=mat('#3d5d7c'),petDog=mat('#b88753'),petCat=mat('#8a9199')
    const flames:THREE.Mesh[]=[]
    for(const t of things){const group=new THREE.Group();group.position.copy(point(t.x,t.y));objectGroup.add(group)
      if(t.kind==='wall'){
        const w=t.w*UNIT,d=t.h*UNIT,h=1.05
        if(t.shape==='circle'){const m=new THREE.Mesh(new THREE.CylinderGeometry(w/2,w/2,h,24),wallMat);m.position.y=h/2;m.castShadow=true;m.receiveShadow=true;group.add(m)}else{const b=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),wallMat);b.position.y=h/2;b.castShadow=true;b.receiveShadow=true;group.add(b);const cap=new THREE.Mesh(new THREE.BoxGeometry(w*1.04,.12,d*1.04),wallTop);cap.position.y=h+.06;cap.castShadow=true;group.add(cap)}
      }else if(t.kind==='fire'){
        const w=t.w*UNIT,d=t.h*UNIT;const base=new THREE.Mesh(new THREE.BoxGeometry(w,.12,d),fireMat);base.position.y=.08;base.receiveShadow=true;group.add(base)
        for(let i=0;i<4;i++){const cone=new THREE.Mesh(new THREE.ConeGeometry(.13+(i%2)*.06,.42+(i%3)*.09,7),flameMat.clone());cone.position.set((i-1.5)*w*.19,.34+(i%2)*.06,(i%2-.5)*d*.3);cone.castShadow=true;group.add(cone);flames.push(cone)}
      }else if(t.kind==='person'){
        if(t.posture==='lying'){const torso=new THREE.Mesh(new THREE.BoxGeometry(.9,.32,.43),cloth);torso.position.set(0,.25,0);torso.castShadow=true;group.add(torso);const head=new THREE.Mesh(new THREE.SphereGeometry(.19,12,10),skin);head.position.set(-.52,.31,0);head.castShadow=true;group.add(head);for(const side of [-1,1]){const leg=new THREE.Mesh(new THREE.BoxGeometry(.38,.16,.17),cloth);leg.position.set(.54,.17,side*.13);group.add(leg)}}else{const body=new THREE.Mesh(new THREE.CapsuleGeometry(.22,.58,4,8),cloth);body.position.y=.68;body.castShadow=true;group.add(body);const head=new THREE.Mesh(new THREE.SphereGeometry(.2,14,12),skin);head.position.y=1.18;head.castShadow=true;group.add(head);for(const side of [-1,1]){const limb=new THREE.Mesh(new THREE.CylinderGeometry(.07,.09,.55,8),skin);limb.position.set(side*.31,.65,0);limb.rotation.z=side*.12;limb.castShadow=true;group.add(limb);const leg=new THREE.Mesh(new THREE.CylinderGeometry(.085,.11,.5,8),wallMat);leg.position.set(side*.13,.25,0);leg.castShadow=true;group.add(leg)}}
      }else{
        const coat=t.petType==='dog'?petDog:petCat;const body=new THREE.Mesh(new THREE.SphereGeometry(.34,14,10),coat);body.scale.set(1.25,.68,.72);body.position.y=.3;body.castShadow=true;group.add(body);const head=new THREE.Mesh(new THREE.SphereGeometry(.22,12,10),coat);head.position.set(.3,.39,0);head.castShadow=true;group.add(head);if(t.petType==='cat')for(const side of [-1,1]){const ear=new THREE.Mesh(new THREE.ConeGeometry(.09,.23,5),coat);ear.position.set(.25,.62,side*.12);group.add(ear)}
      }
    }
    const rover=new THREE.Group();scene.add(rover)
    const trackMat=mat('#17211d'),bodyMat=mat('#365849'),glass= new THREE.MeshStandardMaterial({color:'#15231e',metalness:.25,roughness:.28}),mint= new THREE.MeshStandardMaterial({color:'#83e0b7',emissive:'#37ad7e',emissiveIntensity:.7})
    for(const side of [-1,1]){const track=new THREE.Mesh(new THREE.BoxGeometry(.28,.48,1.05),trackMat);track.position.set(side*.43,.31,0);track.castShadow=true;rover.add(track);for(let i=0;i<5;i++){const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.105,.105,.31,12),mat('#53665a'));wheel.rotation.z=Math.PI/2;wheel.position.set(side*.45,.15,-.42+i*.21);rover.add(wheel)}}
    const chassis=new THREE.Mesh(new THREE.BoxGeometry(.72,.44,.94),bodyMat);chassis.position.y=.5;chassis.castShadow=true;rover.add(chassis);const cab=new THREE.Mesh(new THREE.BoxGeometry(.46,.22,.44),glass);cab.position.set(0,.82,.05);cab.castShadow=true;rover.add(cab);const nose=new THREE.Mesh(new THREE.ConeGeometry(.16,.35,4),mint);nose.rotation.x=-Math.PI/2;nose.position.set(0,.6,-.62);rover.add(nose)
    const sensor=new THREE.Group();sensor.position.set(0,.92,-.12);rover.add(sensor);const mast=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,.36,8),mat('#afb7a3'));mast.position.y=.18;sensor.add(mast);const head=new THREE.Mesh(new THREE.BoxGeometry(.22,.12,.18),mint);head.position.set(0,.38,-.04);sensor.add(head)
    const beamMat=new THREE.MeshBasicMaterial({color:'#86eac0',transparent:true,opacity:.2,side:THREE.DoubleSide,depthWrite:false});const beamGeo=new THREE.BufferGeometry();const beamVerts=new Float32Array([0,0,0,-.35,-.01,-4.4,.35,-.01,-4.4]);beamGeo.setAttribute('position',new THREE.BufferAttribute(beamVerts,3));beamGeo.computeVertexNormals();const beam=new THREE.Mesh(beamGeo,beamMat);beam.position.set(0,.08,-.63);rover.add(beam)
    const sensorRay=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0,.02,0),new THREE.Vector3(0,.02,-7.75)]),new THREE.LineBasicMaterial({color:'#61f0bc'}));sensor.add(sensorRay)
    const target=new THREE.Vector3(0,0,0);let theta=.68,phi=.98,distance=29,dragging=false,lastX=0,lastY=0,frame=0
    const updateCamera=()=>{const zdist=distance/zoomRef.current;camera.position.set(target.x+zdist*Math.sin(theta)*Math.sin(phi),target.y+zdist*Math.cos(phi),target.z+zdist*Math.cos(theta)*Math.sin(phi));camera.lookAt(target)}
    const resize=()=>{const w=root.clientWidth,h=root.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();updateCamera()};const observer=new ResizeObserver(resize);observer.observe(root);resize()
    const down=(e:PointerEvent)=>{dragging=true;lastX=e.clientX;lastY=e.clientY;root.setPointerCapture(e.pointerId)};const move=(e:PointerEvent)=>{if(!dragging)return;theta-= (e.clientX-lastX)*.008;phi=THREE.MathUtils.clamp(phi+(e.clientY-lastY)*.006,.25,1.48);lastX=e.clientX;lastY=e.clientY;updateCamera()};const up=()=>{dragging=false};const wheel=(e:WheelEvent)=>{e.preventDefault();distance=THREE.MathUtils.clamp(distance*Math.exp(e.deltaY*.001),16,52);updateCamera()};root.addEventListener('pointerdown',down);root.addEventListener('pointermove',move);root.addEventListener('pointerup',up);root.addEventListener('pointercancel',up);root.addEventListener('wheel',wheel,{passive:false})
    const render=(time:number)=>{frame=requestAnimationFrame(render);const p=poseRef.current;rover.position.copy(point(p.x,p.y,.04));rover.rotation.y=-p.heading-Math.PI/2;sensor.rotation.y=-servoRef.current*Math.PI/180;flames.forEach((f,i)=>{f.scale.y=.88+Math.sin(time*.006+i*2)*.16});renderer.render(scene,camera)};frame=requestAnimationFrame(render)
    return()=>{cancelAnimationFrame(frame);observer.disconnect();root.removeEventListener('pointerdown',down);root.removeEventListener('pointermove',move);root.removeEventListener('pointerup',up);root.removeEventListener('pointercancel',up);root.removeEventListener('wheel',wheel);renderer.dispose();root.removeChild(renderer.domElement)}
  },[things])
  return <div className="scene3d" ref={host}><div className="scene3d-hint">3D DIGITAL TWIN <span>DRAG TO ORBIT · SCROLL TO ZOOM</span></div></div>
}
