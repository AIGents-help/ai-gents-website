document.querySelectorAll('[data-picker]').forEach(function(p){
  var b=p.querySelectorAll('.sol'),v=p.querySelectorAll('.pp'),a=p.querySelector('.answer'),home=a.parentNode,mq=window.matchMedia('(max-width:900px)');
  function place(){var t=p.querySelector('.sol[aria-pressed=true]');if(mq.matches&&t){t.parentNode.appendChild(a)}else if(a.parentNode!==home){home.appendChild(a)}}
  function show(i){b.forEach(function(x){x.setAttribute('aria-pressed',String(+x.dataset.i===i))});v.forEach(function(x,k){x.hidden=k!==i});place()}
  p.addEventListener('click',function(e){var t=e.target.closest('.sol');if(t)show(+t.dataset.i)});
  (mq.addEventListener?mq.addEventListener('change',place):mq.addListener(place));place();
});
