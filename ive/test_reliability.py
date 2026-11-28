import tempfile, unittest, concurrent.futures
from pathlib import Path
from unittest.mock import patch
import numpy as np
from fastapi.testclient import TestClient
import server

class FakeModel:
    def __init__(self): self.calls=0
    def generate_custom_voice(self, **kw):
        self.calls+=1
        return [np.sin(np.arange(24000)*.1).astype(np.float32)*.2],24000

class Reliability(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(); self.addCleanup(self.tmp.cleanup)
        self.fake=FakeModel()
        for obj, name, value in [(server,'CACHE',Path(self.tmp.name)),(server,'TOKEN','secret-test-token'),(server,'model',lambda:self.fake)]:
            p=patch.object(obj,name,value); p.start(); self.addCleanup(p.stop)
        self.client=TestClient(server.app,base_url='https://voice.example')
        self.headers={'Authorization':'Bearer secret-test-token'}
    def test_remote_auth(self):
        p={'text':'Evidence (Smith et al., 2024).'}
        self.assertEqual(self.client.post('/api/ive/synthesize',json=p).status_code,401)
        self.assertEqual(self.client.post('/api/ive/synthesize',json=p,headers={'Authorization':'Bearer wrong'}).status_code,401)
        self.assertEqual(self.fake.calls,0)
        self.assertEqual(self.client.post('/api/ive/synthesize',json=p,headers=self.headers).status_code,200)
    def test_full_document_and_replay(self):
        for i in range(446):
            p={'text':f'Passage {i}: Evidence (Smith et al., 2024) suggests continuity.','voice':'Serena'}
            r=self.client.post('/api/ive/synthesize',json=p,headers=self.headers)
            self.assertEqual(r.status_code,200); self.assertEqual(r.content[:4],b'RIFF')
        self.assertEqual(self.fake.calls,446)
        for i in range(446):
            p={'text':f'Passage {i}: Evidence (Smith et al., 2024) suggests continuity.','voice':'Serena'}
            r=self.client.post('/api/ive/synthesize',json=p,headers=self.headers)
            self.assertEqual(r.status_code,200)
        self.assertEqual(self.fake.calls,446)
    def test_duplicate_concurrent_requests(self):
        p=server.Narration(text='Repeat this passage.')
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
            results=list(pool.map(lambda _:server.synthesize(p),range(8)))
        self.assertEqual(self.fake.calls,1)
        self.assertTrue(all(r==results[0] for r in results))
    def test_silent_audio_rejected(self):
        with patch.object(self.fake,'generate_custom_voice',return_value=([np.zeros(24000)],24000)):
            r=self.client.post('/api/ive/synthesize',json={'text':'Silent test.'},headers=self.headers)
            self.assertEqual(r.status_code,503)
    def test_invalid_voice_and_length(self):
        for p in [{'text':'Test','voice':'Other'},{'text':'x'*1601},{'text':' '}]:
            self.assertEqual(self.client.post('/api/ive/synthesize',json=p,headers=self.headers).status_code,422)
        self.assertEqual(self.fake.calls,0)
    def test_speaker_isolation(self):
        for voice in ['Serena','Aiden','Ryan']:
            self.assertEqual(self.client.post('/api/ive/synthesize',json={'text':'Same passage.','voice':voice},headers=self.headers).status_code,200)
        self.assertEqual(self.fake.calls,3)
if __name__=='__main__': unittest.main()
