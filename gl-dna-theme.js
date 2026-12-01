/* Light / dark switch for the DNA preview pages. Additive: loads after nothing, needs nothing.
   Cycles Auto (follow the phone) > Light > Dark. Saved on this device only (localStorage "gl_dna_theme"). */
(function(){
  var KEY='gl_dna_theme',root=document.documentElement;
  function get(){try{var v=localStorage.getItem(KEY);return v==='light'||v==='dark'?v:'auto'}catch(e){return 'auto'}}
  function apply(m){if(m==='light'||m==='dark')root.setAttribute('data-theme',m);else root.removeAttribute('data-theme')}
  apply(get());
  var LABEL={auto:'◐ Auto',light:'☀ Light',dark:'☾ Dark'};
  function mount(){
    if(document.querySelector('.dna-theme-btn'))return;
    var b=document.createElement('button');b.type='button';b.className='dna-theme-btn';b.setAttribute('aria-label','Switch light or dark mode');
    function paint(){var m=get();b.textContent=LABEL[m];b.title='Theme: '+m+' (tap to change)'}
    b.addEventListener('click',function(){var m=get(),n=m==='auto'?'light':m==='light'?'dark':'auto';try{if(n==='auto')localStorage.removeItem(KEY);else localStorage.setItem(KEY,n)}catch(e){}apply(n);paint()});
    paint();document.body.appendChild(b);
  }
  if(document.body)mount();else document.addEventListener('DOMContentLoaded',mount);
})();
