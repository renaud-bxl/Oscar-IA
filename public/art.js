'use strict'
const icons={
 secondBrain:'M12 5Q13.2 10.8 19 12Q13.2 13.2 12 19Q10.8 13.2 5 12Q10.8 10.8 12 5ZM8.1 3.2a9.6 9.6 0 0 0-5.3 11.6M4.6 18a9.6 9.6 0 0 0 14.8 0M21.2 14.8A9.6 9.6 0 0 0 16 3.2M2.6 17a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0Z',
 home:'M3 10 12 3 21 10V20H15V14H9V20H3Z',
 box:'M12 3 3 8v9l9 5 9-5V8ZM3 8l9 5 9-5M12 13v9M7 6l10 5',
 plus:'M5 12h14M12 5v14',minus:'M5 12h14',
 folder:'M3 19V5h7l2 3h9v11Z M4 11h16',
 brain:'M10 5a3 3 0 0 0-6 2 4 4 0 0 0-1 7 4 4 0 0 0 3 5 3 3 0 0 0 5-1V6ZM14 5a3 3 0 0 1 6 2 4 4 0 0 1 1 7 4 4 0 0 1-3 5 3 3 0 0 1-5-1V6ZM4 7l2 2M20 7l-2 2M7 15q1-3 4-2M17 15q-1-3-4-2',
 team:'M16 20v-1a6 5 0 0 0-12 0v1M6.5 8a3.5 3.5 0 1 1 7 0 3.5 3.5 0 0 1-7 0M17 5a3 3 0 0 1 0 6M18 14q4 1 4 6',
 cpu:'M5 5h14v14H5zM9 9h6v6H9zM9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3',
 arrow:'M4 12h16M14 6l6 6-6 6',chev:'M9 6l6 6-6 6',down:'M6 9l6 6 6-6',
 play:'M7 4v16l13-8Z', stop:'M5 5h14v14H5Z', close:'M6 6l12 12M6 18 18 6',
 graph:'M9 5a3 3 0 1 1 6 0 3 3 0 0 1-6 0M2 18a3 3 0 1 1 6 0 3 3 0 0 1-6 0M16 18a3 3 0 1 1 6 0 3 3 0 0 1-6 0M8 18h8M6 15l5-7M18 15l-5-7',
 list:'M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5',
 note:'M5 3h14v13l-5 5H5ZM14 21v-5h5M9 8h6M9 12h4',
 file:'M5 3h9l5 5v13H5ZM14 3v6h5M10 13l-2 2 2 2M14 13l2 2-2 2',
 download:'M4 16v4h16v-4M12 3v12M7 10l5 5 5-5',
 lock:'M5 10h14v11H5ZM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
 refresh:'M20 10a8 8 0 1 0-1 7M20 4v6h-6',
 check:'M4 12l5 5L20 6',
 activity:'M2 12h5l3-8 4 16 3-8h5',
 edit:'M4 16 16 4l4 4L8 20H4ZM13 7l4 4',
 layers:'M12 3 2 8l10 5 10-5ZM2 12l10 5 10-5M2 16l10 5 10-5',
 help:'M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0M9 9a3 3 0 1 1 4 3q-1 .4-1 2M12 17v.1',
 key:'M12 9a5 5 0 1 1 4 4l-3 3h-3v3H7v2H3v-4ZM17 7h.1',
 star:'M12 2q0 10 10 10-10 0-10 10 0-10-10-10Q12 12 12 2Z'
}
const icon=(name,size=18)=>'<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+(icons[name]||'')+'"/></svg>'
function drawArt(canvas,kind){
  if(!canvas)return
  const w=canvas.offsetWidth,h=canvas.offsetHeight,r=Math.min(devicePixelRatio,2)
  canvas.width=w*r;canvas.height=h*r
  const c=canvas.getContext('2d')
  c.scale(r,r)
  let seed=10009
  const rand=()=>((seed=seed*16807%2147483647)/2147483647)
  const {sin,cos,PI}=Math
  if(kind==='orb'){
    c.translate(w*.57,h*.5)
    c.scale(h/300,h/300)
    const glow=c.createRadialGradient(0,0,10,0,0,206)
    glow.addColorStop(0,'#8051ff38');glow.addColorStop(.58,'#5736fb22');glow.addColorStop(1,'#5633dd00')
    c.fillStyle=glow;c.fillRect(-240,-220,480,440)
    c.globalCompositeOperation='lighter'
    for(let i=0;i<800;i++){
      const a=rand()*6.28,rad=90+rand()**2*170
      c.fillStyle='rgba(173,164,255,'+rand()**3*.62+')'
      const sz=rand()*1.5
      c.beginPath();c.arc(rad*cos(a)*1.5,rad*sin(a)*.78,sz*.55,0,7);c.fill()
    }
    c.rotate(-.30)
    for(let j=0;j<175;j++){
      const u=j/174, b=u*2*PI
      const grad=c.createLinearGradient(-135,-90,105,80)
      grad.addColorStop(0,'#4858e7');grad.addColorStop(.25,'#58b1ff');grad.addColorStop(.51,'#a082ff');grad.addColorStop(.8,'#894ffe');grad.addColorStop(1,'#f28fd9')
      c.strokeStyle=grad;c.globalAlpha=.19+.13*cos(3*b);c.lineWidth=.6
      c.beginPath()
      for(let i=0;i<=420;i++){
        const a=i/420*2*PI,t=b+a*2
        const rad=96+35*cos(t)+10*sin(a*3+b)
        const x=rad*cos(a)*1.22+12*cos(3*a+b),y=rad*sin(a)*.66+33*sin(t)+17*cos(2*a)
        c.lineTo(x,y)
      }
      c.stroke()
    }
  }else if(kind==='hills'){
    const sky=c.createLinearGradient(0,0,0,h)
    sky.addColorStop(0,'#655291');sky.addColorStop(.53,'#eda595');sky.addColorStop(.73,'#ffd3a0');sky.addColorStop(1,'#df9f9e')
    c.fillStyle=sky;c.fillRect(0,0,w,h)
    c.fillStyle='#ffddb5';c.beginPath();c.arc(.68*w,.43*h,.145*h,0,7);c.fill()
    for(let j=0;j<5;j++){
      c.fillStyle=['#a36b89','#814f79','#593e68','#332b52','#211f3c'][j]
      c.beginPath();c.moveTo(0,h)
      let walk=0
      for(let x=0;x<w+1;x++){
        walk=walk*.96+(rand()-.5)*1.5
        c.lineTo(x,h*(.45+j*.105+.105*sin(x/w*4+2.6*j)+.032*sin(.06*x+j)+.012*sin(.2*x))+walk)
      }
      c.lineTo(w,h);c.fill()
    }
    for(let i=0;i<3500;i++){c.fillStyle=rand()<.5?'#ffffff15':'#13052610';c.fillRect(rand()*w,rand()*h,1,1)}
  }
}
