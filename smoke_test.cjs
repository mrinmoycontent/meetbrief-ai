const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const elements = new Map();
const makeEl = id => ({
  id, innerHTML: '', textContent: '', dataset: {}, value: '',
  classList: { add(){}, remove(){}, toggle(){}, contains(){ return false; } },
  listeners: {}, addEventListener(name, fn){ this.listeners[name] = fn; },
  scrollIntoView(){}, focus(){},
});
const ids = ['toast','main-nav','mobile-menu','help-button','page-content','modal-root','sidebar','breadcrumb-page','meeting-nav-count','action-nav-count'];
ids.forEach(id => elements.set(id, makeEl(id)));
const navItems = ['overview','meetings','decisions','commitments','risks','dependencies','effectiveness'].map(page => ({dataset:{page},classList:{toggle(){}}}));
const document = {
  querySelector(selector){ return elements.get(selector.replace(/^#/,'')) || null; },
  querySelectorAll(selector){ return selector === '.nav-item' ? navItems : []; },
  addEventListener(name, fn){ this.listeners ||= {}; this.listeners[name] = fn; },
  createElement(){ return {click(){},remove(){},style:{}}; },
  body:{append(){}},
  listeners:{}
};
const store = {};
const localStorage = {getItem(key){return store[key] || null;},setItem(key,value){store[key]=value;}};
const sandbox = {document,localStorage,window:{scrollTo(){}},console,Date,JSON,Math,String,Number,Array,Object,Map,Set,Blob:function(){},URL:{createObjectURL(){return '';},revokeObjectURL(){}},setTimeout(){return 1;},clearTimeout(){}};
vm.runInNewContext(fs.readFileSync(__dirname + '/../public/app.js','utf8'), sandbox);
assert(elements.get('page-content').innerHTML.includes('Execution overview'));
for (const page of ['overview','meetings','decisions','commitments','risks','dependencies','effectiveness','new-meeting']) {
  document.listeners.click({target:{closest(selector){return selector==='[data-page]'?{dataset:{page}}:null;}}});
  assert(elements.get('page-content').innerHTML.length > 100, `Page did not render: ${page}`);
  assert(elements.get('breadcrumb-page').textContent.length > 0, `Breadcrumb missing: ${page}`);
}
assert(elements.get('page-content').innerHTML.includes('Meeting notes'));
console.log('MeetBrief smoke test passed: all 8 views render.');
