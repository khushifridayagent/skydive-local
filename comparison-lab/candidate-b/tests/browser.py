"""Offline end-to-end checks of the owned browser fixture, not an OS test.
Set FIELDGUIDE_BROWSER to an existing Chromium executable, or let Playwright find one.
Set FIELDGUIDE_SHOTS=1 to save three synthetic screenshots under proof/.
"""
from importlib.metadata import version
import os
from pathlib import Path
import unittest
from playwright.sync_api import sync_playwright

BASE = Path(__file__).resolve().parents[1]
INDEX = (BASE / 'index.html').as_uri()
FILES = {(BASE / path).as_uri() for path in
         ('index.html','desk.css','desk.js','core.js','candidate-v2.js')}
ACT = 'label:has(input[value="act"])'
PRACTICE = 'label:has(input[value="practice"])'
SAMPLE = '- [ ] Review the route\n- [ ] Test the compass\n- [ ] Pack the radio'


class Desk(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.p = sync_playwright().start()
        cls.b = cls.p.chromium.launch(executable_path=os.getenv('FIELDGUIDE_BROWSER'),
                                      headless=True, args=['--disable-gpu'])
        print('Playwright', version('playwright'), 'Chromium', cls.b.version, 'file:// offline',flush=True)

    @classmethod
    def tearDownClass(cls):
        cls.b.close()
        cls.p.stop()

    def setUp(self):
        self.new_page()

    def new_page(self, width=1366, height=768, scale=1):
        if hasattr(self, 'page'):
            self.finish_page()
        self.errors = []
        self.requests = []
        self.context = self.b.new_context(viewport={'width':width,'height':height},
                                          device_scale_factor=scale, offline=True,
                                          service_workers='block',accept_downloads=False)
        self.context.on('request',lambda request:self.requests.append(request.url))
        self.page = self.context.new_page()
        self.page.set_default_timeout(3500)
        self.page.on('pageerror',lambda e:self.errors.append(str(e)))
        self.page.on('console',lambda m:self.errors.append(m.text) if m.type=='error' else None)
        self.page.goto(INDEX)
        self.phase('idle')
        self.start = self.document()

    def finish_page(self):
        self.context.close()
        self.assertEqual(self.errors,[])
        self.assertEqual(set(self.requests),FILES)

    def tearDown(self):
        self.finish_page()

    def phase(self, name, timeout=3500):
        self.page.wait_for_selector('body[data-phase="'+name+'"]',timeout=timeout)

    def document(self):
        return self.page.input_value('#source')

    def proposed(self):
        return self.page.text_content('#preview')

    def click(self, selector):
        self.page.click(selector)

    def edit(self, command='Number lines', source=None):
        self.click(ACT)
        if source is not None:
            self.page.fill('#source',source)
        if command is not None:
            self.page.fill('#request',command)
        self.click('#go')
        self.phase('preview')

    def begin(self, command='Number lines'):
        self.edit(command)
        self.click('#approve')
        self.phase('running')

    def screenshot(self,name):
        if os.getenv('FIELDGUIDE_SHOTS')=='1':
            path=BASE/'proof'
            path.mkdir(exist_ok=True)
            self.page.screenshot(path=str(path/(name+'.png')))

    def guide(self, label, element):
        self.page.fill('#request','Show me '+label)
        self.click('#go')
        self.phase('guided')
        point = self.page.locator('#marker i').bounding_box()
        rect = self.page.locator(element).bounding_box()
        self.assertIsNotNone(point)
        for axis,extent in [('x','width'),('y','height')]:
            self.assertAlmostEqual(rect[axis]+rect[extent]/2,point[axis]+point[extent]/2,delta=.1)
        hit=self.page.evaluate("""selector=>{
          const m=document.querySelector('#marker i').getBoundingClientRect();
          return document.querySelector(selector).contains(document.elementFromPoint(m.x+m.width/2,m.y+m.height/2));
        }""",element)
        self.assertTrue(hit,'the marker must not intercept the point')
        self.assertEqual(self.document(),self.start)
        self.assertTrue(self.page.is_disabled('#approve'))

    def test_default_guide_and_clear(self):
        self.guide('Document','#source')
        self.screenshot('guide')
        self.click('#stop')
        self.phase('stopped')
        self.assertTrue(self.page.is_hidden('#marker'))

    def test_redirect_guide(self):
        self.guide('Document','#source')
        self.page.fill('#request','Show me Request')
        self.assertTrue(self.page.is_hidden('#marker'))
        self.guide('Request','#request')

    def test_disabled_undo_not_guided(self):
        self.page.fill('#request','Show me Undo')
        self.click('#go')
        self.phase('held')
        self.assertTrue(self.page.is_hidden('#marker'))

    def test_guide_bounded_not_general_agent(self):
        self.page.fill('#request','Open desktop and send a message')
        self.click('#go')
        self.phase('held')
        self.assertEqual(self.document(),self.start)

    def test_guide_follows_new_observation_not_stale_cursor(self):
        self.guide('Document','#source')
        self.page.eval_on_selector('#source',"e=>e.style.transform='translateY(4px)'")
        self.phase('held')
        self.assertTrue(self.page.is_hidden('#marker'))
        self.guide('Document','#source')

    def test_practice_no_approval(self):
        self.click(PRACTICE)
        self.click('#go')
        self.phase('preview')
        self.assertEqual(self.proposed(),SAMPLE)
        self.assertTrue(self.page.is_disabled('#approve'))
        self.page.keyboard.press('Enter')
        self.assertEqual(self.document(),self.start)

    def test_edit_three_stages_and_exact_undo(self):
        self.edit(None)
        self.screenshot('preview')
        self.assertEqual(self.proposed(),SAMPLE)
        self.assertEqual(self.document(),self.start)
        self.click('#approve')
        self.phase('running')
        self.assertTrue(self.page.is_disabled('#approve'))
        self.page.wait_for_function("()=>document.getElementById('progress').textContent==='2 / 3'")
        self.assertEqual(self.document(),self.start)
        self.phase('done')
        self.assertEqual(self.document(),SAMPLE)
        self.screenshot('verified')
        self.click('#undo')
        self.phase('undone')
        self.assertEqual(self.document(),self.start)
        self.assertTrue(self.page.is_disabled('#undo'))

    def test_approval_untrusted_script_click_no_op(self):
        self.edit()
        self.page.eval_on_selector('#approve','e=>e.click()')
        self.phase('preview')
        self.assertTrue(self.page.is_enabled('#approve'))
        self.assertEqual(self.document(),self.start)

    def test_no_approval_or_undo_on_loaded_data_before_preview(self):
        self.assertTrue(self.page.is_disabled('#approve'))
        self.assertTrue(self.page.is_disabled('#undo'))

    def test_edits_to_committed_document_disable_undo(self):
        self.begin()
        self.phase('done')
        self.page.fill('#source','manual edit')
        self.assertTrue(self.page.is_disabled('#undo'))
        self.assertEqual(self.document(),'manual edit')

    def test_independent_document_switch_keeps_manual_data_in_memory(self):
        self.page.fill('#source','original manual text')
        self.click('#sample')
        self.assertIn('Team,Hours,Stage',self.document())
        self.click('#sample')
        self.assertEqual(self.document(),'original manual text')

    def test_csv_table_verified(self):
        self.click('#sample')
        self.edit(None)
        self.assertEqual(self.proposed(),'Team,Sum Hours\nField,3.75\nDesign,1.75')
        self.click('#approve')
        self.phase('done',5000)
        self.assertEqual(self.document(),self.proposed())

    def test_unsupported_action(self):
        self.click(ACT)
        self.page.fill('#request','Restart the PC')
        self.click('#go')
        self.phase('held')
        self.assertEqual(self.document(),self.start)
        self.assertTrue(self.page.is_disabled('#approve'))

    def test_inert_markup_round_trip(self):
        value='<strong>Literal</strong>\n<tag>Text</tag>'
        self.edit('Reverse lines',value)
        self.assertEqual(self.proposed(),'<tag>Text</tag>\n<strong>Literal</strong>')
        self.assertEqual(self.page.locator('#preview *').count(),0)
        self.assertEqual(self.document(),value)
        self.assertNotIn('Literal',self.page.text_content('#event'))

    def test_unicode_preservation(self):
        self.edit('Trim lines',' अभ्यास  \n  नमस्ते 👋  ')
        self.assertEqual(self.proposed(),'अभ्यास\nनमस्ते 👋')
        self.click('#approve')
        self.phase('done')
        self.assertEqual(self.document(),'अभ्यास\nनमस्ते 👋')

    def test_hidden_controls_refused(self):
        self.click(ACT)
        self.page.fill('#source','a\u200bb')
        self.click('#go')
        self.phase('held')
        self.assertTrue(self.page.is_disabled('#approve'))

    def test_long_scroll_requires_reaching_bottom(self):
        self.edit('Number lines','\n'.join('item'+str(i) for i in range(70)))
        self.assertTrue(self.page.is_disabled('#approve'))
        self.page.eval_on_selector('#preview','e=>e.scrollTop=e.scrollHeight')
        self.page.wait_for_selector('#approve:enabled')
        self.page.eval_on_selector('#preview','e=>e.scrollTop=0')
        self.page.wait_for_selector('#approve:disabled')

    def test_changed_command_requires_a_whole_new_preview(self):
        self.begin(None)
        self.page.fill('#request','Reverse lines')
        self.phase('stopped')
        self.assertTrue(self.page.is_disabled('#approve'))
        self.assertEqual(self.proposed(),'')
        self.click('#go')
        self.phase('preview')
        self.assertEqual(self.proposed(),'\n'.join(reversed(self.start.split('\n'))))
        self.page.wait_for_timeout(1000)
        self.assertEqual(self.document(),self.start)

    def test_double_esc_pauses_and_stops(self):
        self.begin()
        self.page.keyboard.press('Escape')
        self.phase('paused')
        self.page.keyboard.press('Escape')
        self.phase('stopped')
        self.page.wait_for_timeout(1000)
        self.assertEqual(self.document(),self.start)

    def test_single_esc_never_resumes(self):
        self.begin()
        self.page.keyboard.press('Escape')
        self.phase('paused')
        self.phase('stopped')
        self.assertEqual(self.document(),self.start)

    def test_expired_preview_refused_using_clock(self):
        self.page.clock.install()
        self.edit()
        self.page.clock.fast_forward(61_000)
        self.phase('held')
        self.assertTrue(self.page.is_disabled('#approve'))
        self.assertEqual(self.document(),self.start)

    def test_changed_source_does_not_revert_user(self):
        self.edit()
        self.page.fill('#source','My manual redirection')
        self.phase('stopped')
        self.assertEqual(self.document(),'My manual redirection')
        self.assertTrue(self.page.is_disabled('#approve'))

    def test_synthetic_post_write_mismatch_no_retry(self):
        self.edit()
        self.page.eval_on_selector('#source',"""e=>{
            const d=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value');
            window.writes=0;
            Object.defineProperty(e,'value',{get(){return d.get.call(this)},
              set(v){window.writes++; d.set.call(this,'Synthetic readback difference')}});
        }""")
        self.click('#approve')
        self.phase('held')
        self.page.wait_for_timeout(1000)
        self.assertEqual(self.page.evaluate('()=>window.writes'),1)
        self.assertIn('uncertain',self.page.text_content('#state').lower())
        self.assertEqual(self.document(),'Synthetic readback difference')
        self.assertTrue(self.page.is_disabled('#undo'))

    def test_guide_keyboard_only(self):
        self.page.focus('#go')
        self.page.keyboard.press('Enter')
        self.phase('guided')
        self.page.focus('#stop')
        self.page.keyboard.press('Space')
        self.phase('stopped')

    def test_local_only_no_browser_state(self):
        self.begin()
        self.phase('done')
        self.assertEqual(self.context.cookies(),[])
        self.assertEqual(self.page.evaluate('()=>[localStorage.length,sessionStorage.length]'),[0,0])
        self.assertEqual(self.page.evaluate('()=>window.location.protocol'),'file:')
        self.assertEqual(self.page.locator('iframe,audio,video,object,embed').count(),0)


def guide_case(label,element):
    def check(self):
        self.guide(label,element)
    return check

for name,label,selector in [('request','Request','#request'),('stop','Stop','#stop'),
                            ('csv','Load CSV','#sample'),('folded','dOcUmEnT','#source')]:
    setattr(Desk,'test_anchor_'+name,guide_case(label,selector))


def size_case(width,height,scale):
    def check(self):
        self.new_page(width,height,scale)
        self.assertTrue(self.page.evaluate('()=>document.documentElement.scrollWidth<=innerWidth'))
        self.guide('Document','#source')
        self.assertEqual(self.page.evaluate('()=>window.devicePixelRatio'),scale)
        if width>=711:
            self.edit('Trim lines')
            self.assertTrue(self.page.is_enabled('#approve'))
    return check

for dims in [(1920,1080,1),(1536,864,1.25),(1280,800,1.5),(1110,580,1.25),
             (1024,700,2),(800,720,1),(390,844,2),(360,820,1)]:
    setattr(Desk,'test_size_'+'_'.join(map(str,dims)).replace('.','_'),size_case(*dims))


def drift_case(script):
    def check(self):
        self.begin()
        self.page.evaluate(script)
        self.phase('held')
        self.assertTrue(self.page.is_disabled('#approve'))
        self.assertEqual(self.proposed(),'')
        self.assertEqual(self.document(),self.start)
    return check

for name,script in {
    'center_covered':"""()=>{
      const s=document.querySelector('#source').getBoundingClientRect();
      const el=document.createElement('div');
      Object.assign(el.style,{position:'fixed',left:(s.x+s.width/2-15)+'px',top:(s.y+s.height/2-15)+'px',
                      width:'30px',height:'30px',zIndex:8});document.body.append(el);
    }""",
    'disabled_source':"()=>document.querySelector('#source').disabled=true",
    'readonly':'()=>document.querySelector("#source").readOnly=true',
    'changed_geometry':"()=>document.querySelector('#source').style.transform='translateX(-1.25px)'",
    'hidden_target':"()=>document.querySelector('#source').style.visibility='hidden'",
    'hidden_result':"()=>document.querySelector('#preview').style.opacity='0'",
    'replaced_node':"""()=>{const n=document.querySelector('#source');n.replaceWith(n.cloneNode(true));}""",
    'second_document':"""()=>{const x=document.createElement('textarea');x.setAttribute('aria-label',' Document ');document.body.append(x);}""",
    'spoof_preview':"()=>document.querySelector('#preview').textContent='different result'",
    'spoof_request':"()=>document.querySelector('#request').value='other request'",
    'changed_label':"()=>document.querySelector('label[for=source]').textContent='Other target'",
    'changed_scale':"()=>Object.defineProperty(window,'devicePixelRatio',{value:1.25})",
}.items():
    setattr(Desk,'test_drift_'+name,drift_case(script))


def stop_case(trigger):
    def check(self):
        self.begin()
        trigger(self.page)
        self.phase('stopped')
        self.page.wait_for_timeout(950)
        self.assertEqual(self.document(),self.start)
        self.assertTrue(self.page.is_disabled('#approve'))
        self.assertEqual(self.proposed(),'')
    return check

for name,trigger in {
    'mouse':lambda page:page.mouse.move(10,250),
    'key':lambda page:page.keyboard.press('Shift'),
    'stop':lambda page:page.click('#stop'),
    'wheel':lambda page:page.mouse.wheel(0,1),
    'focus_event':lambda page:page.evaluate("()=>window.dispatchEvent(new Event('blur'))"),
    'visibility_event':lambda page:page.evaluate("""()=>{
      Object.defineProperty(document,'hidden',{value:true});document.dispatchEvent(new Event('visibilitychange'));
    }"""),
}.items():
    setattr(Desk,'test_interrupt_'+name,stop_case(trigger))


if __name__ == '__main__':
    unittest.main(verbosity=2)
