const menu = document.querySelector('#menu')
const nav = document.querySelector('nav')
function showMenu(open) {
  nav.classList.toggle('open', open)
  menu.setAttribute('aria-expanded', String(open))
  menu.textContent = open ? 'Close ×' : 'Menu ☰'
}
menu.onclick = () => showMenu(!nav.classList.contains('open'))
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {
    event.preventDefault()
    showMenu(false)
    menu.focus()
  }
})
document.querySelector('#print')?.addEventListener('click', () => window.print())

const atlas = document.querySelector('.atlas')
const buttons = [...document.querySelectorAll('[data-id]')]
const filters = [...document.querySelectorAll('[data-domain]')]
let visible = buttons
let selected
function select(button) {
  selected = button
  const id = button.dataset.id
  buttons.forEach(item => item.setAttribute('aria-pressed', String(item === selected)))
  document.querySelectorAll('.inspection').forEach(item => item.hidden = item.id !== 'view-' + id)
  document.querySelectorAll('[data-preview]').forEach(item => item.hidden = item.dataset.preview !== id)
  history.replaceState(null, '', '#' + id)
}
buttons.forEach(button => {
  button.onclick = () => select(button)
})
filters.forEach(filter => {
  filter.onclick = () => {
    filters.forEach(item => item.setAttribute('aria-pressed', String(item === filter)))
    visible = buttons.filter(button => {
      const row = button.closest('[data-group]')
      row.hidden = filter !== filters[0] && row.dataset.group !== filter.dataset.domain
      return !row.hidden
    })
    select(visible.includes(selected) ? selected : visible[0])
  }
})
if (buttons.length) select(buttons.find(button => button.dataset.id === location.hash.slice(1)) || buttons[0])

if (atlas) {
  const panel = document.querySelector('.inspector')
  const domains = document.querySelector('.domains')
  const fullscreen = document.querySelector('#fullscreen')
  const dismiss = document.querySelector('#dismiss')
  const count = document.querySelector('#count')
  const hero = document.querySelector('.hero')
  function syncFullscreen() {
    const active = Boolean(document.fullscreenElement) || hero.classList.contains('immersive')
    fullscreen.title = active ? 'Exit fullscreen' : 'Enter fullscreen'
    fullscreen.setAttribute('aria-label',fullscreen.title)
    fullscreen.setAttribute('aria-pressed',String(active))
  }
  fullscreen.onclick = async () => {
    if (document.fullscreenElement) await document.exitFullscreen()
    else if (document.fullscreenEnabled) {
      try { await hero.requestFullscreen() }
      catch { hero.classList.toggle('immersive') }
    } else hero.classList.toggle('immersive')
    syncFullscreen()
  }
  document.addEventListener('fullscreenchange',syncFullscreen)
  document.addEventListener('pointerdown', event => {
    if (!domains.contains(event.target)) domains.open = false
  })
  const spiral = atlas.querySelector('.spiral')
  const dust = atlas.querySelector('.dust')
  const motion = document.querySelector('#motion')
  const home = document.querySelector('#home')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const positions = [[39,25],[80,40],[25,71],[62,21],[70,72],[13,39],[46,84],[85,61],[30,46],[55,66],[47,12],[35,60],[64,48],[17,56],[57,87]]
  const stars = buttons.map((node, i) => {
    const [x,y] = positions[i] || [50,50]
    const leader = document.createElement('i')
    node.append(leader)
    return {node, label:node.querySelector('span'), leader, x: x/100 - .5, y: y/100 - .5}
  })
  const camera = {x:0, y:0, z:0, zoom:1, framing:0}
  let universe
  let lift = 0
  let angle = 0
  let playing = !reduced.matches
  let inView = true
  let flight = null
  let focused = null
  let frame = 0
  let lastTime = 0
  let width, height
  const pointers = new Map()
  const clamp = (n, min, max) => Math.max(min, Math.min(n, max))

  // Rotate in the galaxy plane, then project its coordinates into the viewport.
  function project(star) {
    if (universe) {
      const p = star.planet.position
      return {x:p.x/10,y:p.y/10,z:p.z/10}
    }
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    return {x: star.x*cos - star.y*sin, y: star.x*sin + star.y*cos}
  }

  // Work in screen pixels so text stays readable at any scene scale.
  const overlays = [...document.querySelectorAll('header,.intro,.domains,.camera,.travel,.inspector')]
  const directions = [[1,-1],[-1,-1],[1,1],[-1,1],[1,0],[-1,0],[0,-1],[0,1]]
  function layoutLabels() {
    const occupied = []
    function reserve(x,y,w,h) {
      occupied.push({left:x-4,top:y-3,right:x+w+4,bottom:y+h+3})
    }
    function available(x,y,w,h) {
      return x>=6 && y>=6 && x+w<=width-6 && y+h<=height-6 &&
        !occupied.some(b => x < b.right && y < b.bottom && x+w > b.left && y+h > b.top)
    }
    for (const element of overlays) {
      if (document.fullscreenElement && !hero.contains(element)) continue
      const box = element.getBoundingClientRect()
      if (box.width) reserve(box.left,box.top,box.width,box.height)
    }
    const sun = universe?.sun
    if (sun && sun.radius > 0) reserve(sun.x-sun.radius,sun.y-sun.radius,2*sun.radius,2*sun.radius)
    const active = stars.filter(star => !star.node.hidden && star.onScreen)
    for (const star of active) {
      const radius = Math.max(star.node.offsetWidth/2,star.radius || 8)
      reserve(star.px-radius,star.py-radius,2*radius,2*radius)
      star.w = star.label.offsetWidth
      star.h = star.label.offsetHeight
    }
    for (const star of active) {
      const {px,py,w,h,label,leader} = star
      const gap = Math.max(16,(star.radius || 8)+6)
      const side = px > width/2 ? 1 : -1
      let placement
      let best = Infinity
      function consider(x,y) {
        if (!available(x,y,w,h)) return
        const dx = clamp(px,x,x+w)-px
        const dy = clamp(py,y,y+h)-py
        const travel = star.offset ? Math.hypot(x-px-star.offset.x,y-py-star.offset.y) : 0
        const score = Math.hypot(dx,dy)+Math.min(28,travel*.65)
        if (score < best) {
          placement = {x,y,dx,dy}
          best = score
        }
      }
      for (let distance=gap;distance<gap+Math.max(width,height);distance+=h+5) {
        for (const [a,b] of directions) {
          const x = px + side*a*(w/2+distance) - w/2
          const y = py + b*(h/2+distance*.72) - h/2
          consider(clamp(x,6,width-w-6),clamp(y,6,height-h-6))
        }
        if (placement && distance > best) break
        if (distance > gap+90) break
      }
      // In an edge-on view multiple planets can project onto one point.
      if (!placement) {
        for (let y=6;y+h<=height-6;y+=8) {
          for (let x=6;x+w<=width-6;x+=12) consider(x,y)
        }
      }
      label.style.visibility = placement ? '' : 'hidden'
      label.style.opacity = leader.style.opacity = placement ? '1' : '0'
      if (!placement) continue
      const {x,y,dx,dy} = placement
      reserve(x,y,w,h)
      star.offset = {x:x-px,y:y-py}
      label.style.transform = 'translate('+star.offset.x+'px,'+star.offset.y+'px)'
      const start = Math.max(6,(star.radius || 8)*.8)
      leader.style.width = Math.max(0,Math.hypot(dx,dy)-start)+'px'
      leader.style.transform = 'rotate('+Math.atan2(dy,dx)+'rad) translateX('+start+'px)'
    }
  }

  let arriving = false
  function draw() {
    const index = (visible.indexOf(selected)+1) + ' / ' + visible.length
    if (count.textContent !== index) count.textContent = index
    if (arriving && focused && !flight) {
      arriving = false
      panel.hidden = false
      panel.scrollTop = 0
      if (document.activeElement === focused.node && focused.node.matches(":focus-visible")) dismiss.focus({preventScroll:true})
    }
    const portrait = width <= 740 && height > width
    const framing = camera.framing
    const shiftX = portrait ? 0 : -.16*framing
    const shiftY = portrait ? -.21*framing : 0
    const {x,y,zoom} = camera
    if (universe) {
      const target = !flight && !pointers.size &&
        (atlas.querySelector('.node:hover') || atlas.querySelector('.node:focus-visible'))
      universe.render(camera, angle, lift, shiftX, shiftY, target)
    } else {
      const dx = (shiftX-x*zoom)*width
      const dy = (shiftY-y*zoom)*height
      spiral.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + zoom + ') scaleY(' + height/width + ') rotate(' + angle + 'rad)'
      // Nearer stars travel farther across the field during a camera move.
      dust.style.transform = 'translate(' + dx*1.22 + 'px,' + dy*1.22 + 'px) scale(' + (1+(zoom-1)*1.25) + ') rotate(' + angle*.66 + 'rad)'
    }
    for (const star of stars) {
      const node = star.node
      if (node.hidden) continue
      const position = universe ? star : project(star)
      const u = universe ? star.u : (position.x-x)*zoom+shiftX
      const v = universe ? star.v : (position.y-y)*zoom+shiftY
      const outside = star.behind || Math.abs(u) > .5 || Math.abs(v) > .5
      node.style.visibility = outside ? 'hidden' : ''
      star.onScreen = !outside
      if (outside) continue
      star.px = (u+.5)*width
      star.py = (v+.5)*height
      node.style.transform = 'translate(-50%,-50%) translate(' + u*width + 'px,' + v*height + 'px)'
      node.tabIndex = Math.abs(u) > .49 || Math.abs(v) > .49 ? -1 : 0
      node.classList.toggle('destination', focused === star && zoom > (universe ? 6 : 1.65) && Math.abs(u-shiftX)+Math.abs(v-shiftY)<.09)
    }
    layoutLabels()
    const label = Number(zoom.toFixed(1)) + '×'
    if (home.textContent !== label) home.textContent = label
    atlas.classList.toggle('closeup', zoom > 1.3)
  }

  function tick(time) {
    frame = 0
    const dt = lastTime ? Math.min(time-lastTime,50) : 0
    lastTime = time
    if (universe && playing && !pointers.size) {
      universe.advance(dt)
      if (focused && flight) Object.assign(flight.target,project(focused))
      else if (focused) Object.assign(camera,project(focused))
    }
    if (flight) {
      flight.elapsed += dt
      const t = Math.min(1, flight.elapsed/flight.duration)
      const eased = t*t*t*(10+t*(-15+6*t))
      if (flight.rotation) universe.orientation.slerpQuaternions(flight.rotation, flight.identity, eased)
      const sweep = Math.sin(Math.PI * eased)
      lift = flight.initialLift*(1-eased) + flight.arc*sweep
      for (const key of ['x','y','z','zoom','framing']) {
        if (universe && key === 'zoom') {
          camera.zoom = flight.start.zoom * Math.pow(flight.target.zoom/flight.start.zoom,eased)
          continue
        }
        camera[key] = flight.start[key] + (flight.target[key]-flight.start[key])*eased
      }
      if (flight.sweep) {
        camera.x += flight.sweep.x * sweep
        camera.y += flight.sweep.y * sweep
        camera.z += flight.sweep.z * sweep
      }
      if (t === 1) flight = null
    } else if (!universe) {
      angle += dt * Math.PI / 90000
    }
    draw()
    schedule()
  }

  function schedule() {
    const rotate = (universe || atlas.classList.contains('fallback')) && playing && !pointers.size && (focused || !atlas.querySelector('.node:is(:hover,:focus-visible)'))
    const active = inView && !document.hidden && (flight || rotate)
    if (active && !frame) frame = requestAnimationFrame(tick)
    if (!active) {
      cancelAnimationFrame(frame)
      frame = lastTime = 0
    }
  }

  function setRotation(value) {
    if (universe && !value && angle) {
      universe.orientation.copy(universe.direction(angle))
      angle = 0
    }
    playing = value
    motion.textContent = playing ? 'Ⅱ' : '▷'
    motion.title = playing ? 'Pause motion' : 'Play motion'
    motion.setAttribute('aria-label',motion.title)
    schedule()
  }

  function move(target, duration) {
    const initialLift = lift
    target.z ??= 0
    target.framing ??= focused ? 1 : 0
    lift = 0
    const extent = universe ? 1 : Math.min(.47, (target.zoom-1)*.5)
    target.x = clamp(target.x,-extent,extent)
    target.y = clamp(target.y,-extent,extent)
    if (reduced.matches || !duration) {
      flight = null
      Object.assign(camera,target)
      draw()
    } else {
      const separation = Math.hypot(target.x-camera.x,target.y-camera.y,target.z-camera.z)
      const travel = universe && duration > 1000
      const arc = travel ? Math.min(7,separation*(camera.zoom > 2 ? 7 : 2)) : 0
      const sweep = travel ? universe.sweep(separation) : null
      flight = {start:{...camera}, target, duration, elapsed:0, arc, initialLift, sweep}
    }
    schedule()
  }

  function arrivalDistance() {
    const ringed = focused.ringed
    return Math.max(ringed ? 1.16 : .91, (ringed ? 1.14 : .65)*height/width)
  }

  function inspect(node) {
    if (panel.contains(document.activeElement)) atlas.focus({preventScroll:true})
    panel.hidden = true
    arriving = true
    domains.open = false
    hero.classList.add('visiting')
    select(node)
    const preview = panel.querySelector('.inspection:not([hidden]) .readme')
    if (preview && !preview.hasAttribute('src')) {
      preview.onerror = () => { preview.hidden = true }
      preview.src = preview.dataset.src
    }
    if (!universe) setRotation(false)
    focused = stars.find(star => star.node === node)
    move({...project(focused),zoom:universe ? universe.overview/arrivalDistance() : 2.8}, universe ? 2150 : 1050)
  }

  dismiss.onclick = () => {
    reset()
    atlas.focus({preventScroll:true})
  }
  function reset() {
    arriving = false
    panel.hidden = true
    hero.classList.remove('visiting')
    focused = null
    const rotation = universe?.direction(angle)
    if (universe) angle = 0
    move({x:0,y:0,zoom:1},1200)
    if (universe && flight) {
      flight.rotation = rotation
      flight.identity = rotation.clone().identity()
    } else if (universe) {
      universe.orientation.identity()
      draw()
    }
  }

  function zoomBy(factor, u=0, v=0, duration=260) {
    if (!universe) setRotation(false)
    const from = flight && flight.duration <= 260 ? flight.target : camera
    const zoom = clamp(from.zoom*factor,1,universe ? universe.overview/.48 : 5)
    if (focused && zoom < (universe ? 3 : 1.4)) {
      reset()
      return
    }
    if (universe) {
      const blend = Math.min(1,(zoom-1)/2)
      const center = focused ? project(focused) : from
      move({x:center.x*blend,y:center.y*blend,z:center.z*blend,zoom},duration)
      return
    }
    const delta = 1/from.zoom - 1/zoom
    move({x:from.x+u*delta,y:from.y+v*delta,zoom},duration)
  }

  for (const star of stars) {
    const node = star.node
    node.onclick = () => inspect(node)
    function refreshHighlight() {
      if (universe) draw()
      schedule()
    }
    node.onfocus = () => {
      if (!focused && node.matches(':focus-visible') && camera.zoom > 1) {
        setRotation(false)
        move({...project(star),zoom:camera.zoom},0)
      }
      refreshHighlight()
    }
    for (const event of ['pointerenter','pointerleave','blur']) node.addEventListener(event, refreshHighlight)
  }
  filters.forEach(button => button.addEventListener('click', () => {
    domains.querySelector('summary').textContent = button.textContent
    domains.open = false
    domains.querySelector('summary').focus()
    reset()
  }))
  function step(direction) {
    inspect(visible[(visible.indexOf(selected)+direction+visible.length)%visible.length])
  }
  document.querySelector('#prev').onclick = () => step(-1)
  document.querySelector('#next').onclick = () => step(1)
  motion.onclick = () => {
    if (!universe && !playing && (camera.zoom > 1 || flight)) reset()
    setRotation(!playing)
    draw()
  }
  home.onclick = reset
  document.querySelector('#out').onclick = () => zoomBy(1/1.35)
  document.querySelector('#in').onclick = () => zoomBy(1.35)
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented) return
    if (event.key === 'Escape' && domains.open) {
      domains.open = false
      return
    }
    if (event.key === 'Escape' && hero.classList.contains('immersive') && !focused) {
      hero.classList.remove('immersive')
      syncFullscreen()
      return
    }
    if (event.ctrlKey || event.metaKey || event.altKey || nav.classList.contains('open')) return
    if (['+','=','-'].includes(event.key)) zoomBy(event.key === '-' ? 1/1.35 : 1.35)
    else if (['Escape','0'].includes(event.key)) reset()
    else if (atlas.contains(event.target) && (universe || camera.zoom > 1) && event.key.startsWith('Arrow')) {
      event.preventDefault()
      const amount = .18/camera.zoom
      const x = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft')
      const y = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp')
      if (universe) {
        universe.rotate(x*.14,y*.14)
        draw()
      } else move({x:camera.x+x*amount,y:camera.y+y*amount,zoom:camera.zoom},150)
    }
  })

  function anchor(clientX,clientY) {
    const rect = atlas.getBoundingClientRect()
    return [(clientX-rect.left)/width-.5,(clientY-rect.top)/height-.5]
  }
  atlas.addEventListener('wheel', event => {
    if (!event.deltaY || event.target.closest('.camera')) return
    if (event.deltaY > 0 && camera.zoom === 1 && !flight && !event.ctrlKey) return
    event.preventDefault()
    const delta = event.deltaY * (event.deltaMode ? 16 : 1)
    zoomBy(Math.exp(clamp(-delta*.002,-.5,.5)),...anchor(event.clientX,event.clientY),150)
  },{passive:false})

  function distance() {
    const [a,b] = pointers.values()
    return Math.max(1, Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY))
  }
  let dragged = false
  atlas.onpointerdown = event => {
    if (event.button !== 0 || event.target.closest('.camera')) return
    if (!pointers.size) dragged = false
    pointers.set(event.pointerId,event)
    schedule()
  }
  atlas.onpointermove = event => {
    const prev = pointers.get(event.pointerId)
    if (!prev) return
    const dx = event.clientX-prev.clientX
    const dy = event.clientY-prev.clientY
    if (!dragged && Math.hypot(dx,dy)<4) return
    const pinch = pointers.size === 2
    if (!universe && !pinch && camera.zoom === 1) return
    dragged = true
    atlas.setPointerCapture(event.pointerId)
    const oldDistance = pinch ? distance() : 1
    pointers.set(event.pointerId,event)
    if (pinch) {
      const [a,b] = pointers.values()
      zoomBy(distance()/oldDistance,...anchor((a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2),0)
    } else {
      if (!universe) setRotation(false)
      if (universe) {
        if (flight?.rotation) flight.rotation = null
        const speed = 3.6/Math.min(width,height)
        universe.rotate(dx*speed,dy*speed)
        draw()
      } else move({x:camera.x-dx/width/camera.zoom,y:camera.y-dy/height/camera.zoom,zoom:camera.zoom},0)
    }
  }
  atlas.addEventListener('click',event => {
    if (dragged && event.detail && !event.target.closest('.camera')) event.stopPropagation()
  },true)
  function release(event) {
    pointers.delete(event.pointerId)
    schedule()
  }
  for (const type of ['pointerup','pointercancel']) window.addEventListener(type,release)
  reduced.onchange = () => {
    if (flight) move(flight.target,0)
    setRotation(!reduced.matches)
  }
  document.addEventListener('visibilitychange',schedule)
  new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; schedule() }).observe(atlas)
  new ResizeObserver(resize).observe(atlas)
  function resize() {
    width = atlas.clientWidth
    height = atlas.clientHeight
    if (universe) {
      const oldOverview = universe.overview
      universe.resize(width,height)
      if (focused && oldOverview) {
        const zoom = universe.overview / arrivalDistance()
        if (flight) flight.target.zoom = zoom
        else camera.zoom = zoom
      }
    }
    draw()
  }
  document.fonts.ready.then(draw)
  domains.addEventListener('toggle',draw)
  resize()
  setRotation(playing)
  import('./universe.js?v=fly').then(async module => {
    universe = await module.createUniverse(atlas,stars)
    schedule()
    flight = null
    resize()
    if (focused) inspect(focused.node)
    const hint = document.createElement('span')
    hint.className = 'orbit-hint'
    hint.textContent = 'Drag to orbit · Select a planet or its name to fly'
    atlas.append(hint)
    atlas.querySelector('#instructions').textContent = 'Drag or use arrow keys to rotate. Select a planet or its name to fly to it. Pinch or use plus and minus to zoom. Escape resets the view.'
    atlas.querySelector('canvas').addEventListener('webglcontextrestored', draw)
  }).catch(error => {
    console.warn('Using the 2D project map', error)
    universe = null
    atlas.classList.remove('spatial')
    atlas.classList.add('fallback')
    schedule()
    for (const {node} of stars) {
      const art = new Image()
      art.alt = ''
      art.src = '/orbital-portfolio/assets/' + node.dataset.id + '.webp'
      node.prepend(art)
    }
    reset()
  })
}
