import http.client
import json
import threading
from http.server import ThreadingHTTPServer
import importlib.util
from pathlib import Path
import unittest
from base64 import b64decode
from io import BytesIO
from pyembroidery import COLOR_CHANGE, COMMAND_MASK, END, JUMP, STITCH, read_dst
from test_engine import fixture

spec=importlib.util.spec_from_file_location('test_api',Path('api/embroidery.py'))
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)


class QuietHandler(module.handler):
    def log_message(self,*args):pass


class HTTPTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server=ThreadingHTTPServer(('127.0.0.1',0),QuietHandler)
        cls.thread=threading.Thread(target=cls.server.serve_forever,daemon=True);cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown();cls.server.server_close();cls.thread.join()

    def request(self,body=None,headers=None,method='POST',path='/api/embroidery',binary=False):
        conn=http.client.HTTPConnection(*self.server.server_address,timeout=10)
        conn.request(method,path,body,headers or {'Content-Type':'application/json'})
        response=conn.getresponse();data=response.read();status=response.status;head=dict(response.getheaders());conn.close();return status,data if binary else json.loads(data),head

    def test_health_and_capabilities_are_truthful(self):
        status,data,headers=self.request(method='GET')
        self.assertEqual(status,200);self.assertEqual(data['capabilities']['machine_test'],'not_tested')
        self.assertEqual(data['storage'],'browser_local_only');self.assertEqual(headers['Cache-Control'],'no-store')

    def test_conversion_and_export_over_real_http(self):
        status,result,_=self.request(json.dumps({'image_base64':fixture(),'colors':2,'width_mm':50}))
        self.assertEqual(status,200);self.assertGreater(result['metrics']['stitch_count'],0)
        status,export,_=self.request(json.dumps({'action':'export','design':result['design'],'format':'dst'}))
        self.assertEqual(status,200);self.assertEqual(export['commands'],result['commands'])

    def test_native_attachment_matches_preview_and_decodes(self):
        _, result, _ = self.request(json.dumps({'image_base64': fixture(), 'colors': 2, 'width_mm': 50}))
        body = 'export=' + json.dumps({'design': result['design'], 'filename': 'sample-crest'}) + '\r\n'
        status, data, headers = self.request(body, {'Content-Type': 'text/plain'},
                                            path='/api/embroidery?download=dst', binary=True)
        self.assertEqual(status, 200)
        self.assertEqual(headers['Content-Type'], 'application/octet-stream')
        self.assertIn('attachment; filename="sample-crest.dst"', headers['Content-Disposition'])
        self.assertEqual(int(headers['Content-Length']), len(data))
        self.assertEqual(data, b64decode(result['file_base64']))
        self.assertTrue(data[:512].startswith(b'LA:'))
        self.assertEqual(data[-3:], b'\x00\x00\xf3')
        decoded = read_dst(BytesIO(data), settings={"trim_at": None, "clipping": False})
        commands = [cmd & COMMAND_MASK for _, _, cmd in decoded.stitches]
        self.assertEqual(commands.count(STITCH), result['metrics']['stitch_count'])
        self.assertEqual(commands.count(JUMP), result['metrics']['jump_count'])
        self.assertEqual(commands.count(COLOR_CHANGE), result['metrics']['color_changes'])
        self.assertEqual(commands[-1], END)

    def test_invalid_design_never_returns_attachment(self):
        body = 'export={"design":{},"filename":"sample-crest"}\r\n'
        status, data, headers = self.request(body, {'Content-Type': 'text/plain'},
                                             path='/api/embroidery?download=dst')
        self.assertEqual(status, 400)
        self.assertIn('error', data)
        self.assertNotIn('Content-Disposition', headers)

    def test_bad_json_media_type_and_non_object(self):
        for raw in ('{bad','[]','null','{"width_mm":NaN}'):
            with self.subTest(raw=raw):self.assertEqual(self.request(raw)[0],400)
        self.assertEqual(self.request('{}',{'Content-Type':'text/plain'})[0],415)

    def test_oversize_request_is_rejected_before_body_is_read(self):
        status,data,_=self.request('',{'Content-Type':'application/json','Content-Length':'3600001'})
        self.assertEqual(status,413);self.assertIn('error',data)

    def test_unsupported_emb_and_auto_satin_are_rejected(self):
        status,_,_=self.request(json.dumps({'stitch_type':'satin','image_base64':fixture()}))
        self.assertEqual(status,400)
        status,data,_=self.request(json.dumps({'action':'export','format':'emb','design':{}}))
        self.assertEqual(status,400);self.assertIn('Not Available',data['error'])


if __name__=='__main__':unittest.main()
